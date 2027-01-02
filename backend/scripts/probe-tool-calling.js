import { randomUUID } from "node:crypto";

const apiKey = process.env.PRAXIOM_API_KEY;
if (!apiKey) {
  console.error("Missing PRAXIOM_API_KEY. Run this only in a trusted environment where the backend secret is already configured.");
  process.exit(2);
}

const endpoint = "https://cloud.praxiomai.io/v1/chat/completions";
const model = "praxiom";
const tool = {
  type: "function",
  function: {
    name: "praxi_capability_probe",
    description: "A harmless diagnostic function used only to test whether this model supports tool calling.",
    parameters: {
      type: "object",
      properties: {
        confirmation: { type: "string", description: "Return the exact phrase PRAxi_TOOL_CALL_OK." }
      },
      required: ["confirmation"],
      additionalProperties: false
    }
  }
};

async function callProvider(payload) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": randomUUID()
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = String(data?.error?.message || "Provider returned an error.");
    throw new Error(`HTTP ${response.status}: ${message.slice(0, 500)}`);
  }
  return data;
}

try {
  console.log("Testing forced function-call support on model:", model);
  const first = await callProvider({
    model,
    messages: [
      { role: "user", content: "Call the supplied diagnostic function now. Use confirmation PRAxi_TOOL_CALL_OK." }
    ],
    tools: [tool],
    tool_choice: { type: "function", function: { name: "praxi_capability_probe" } },
    max_tokens: 120,
    temperature: 0
  });

  const message = first?.choices?.[0]?.message;
  const calls = message?.tool_calls;
  if (!Array.isArray(calls) || !calls.length) {
    console.log("RESULT: NO_STRUCTURED_TOOL_CALL");
    console.log("The endpoint accepted or processed the request but did not return message.tool_calls.");
    console.log("Finish reason:", first?.choices?.[0]?.finish_reason || "not supplied");
    console.log("Message keys:", Object.keys(message || {}).join(", ") || "none");
    process.exit(1);
  }

  const call = calls[0];
  let args;
  try { args = JSON.parse(call.function?.arguments || "{}"); }
  catch { throw new Error("Model returned tool_calls, but arguments were not valid JSON."); }

  if (call.type !== "function" || call.function?.name !== tool.function.name ||
      args.confirmation !== "PRAxi_TOOL_CALL_OK") {
    throw new Error("Model returned a tool call, but its name or arguments did not match the diagnostic schema.");
  }

  console.log("RESULT: STRUCTURED_TOOL_CALL_CONFIRMED");
  console.log("Function name:", call.function.name);
  console.log("Arguments: valid JSON and schema-matching");

  console.log("Testing tool-result round trip...");
  const second = await callProvider({
    model,
    messages: [
      { role: "user", content: "Call the supplied diagnostic function now. Use confirmation PRAxi_TOOL_CALL_OK." },
      message,
      { role: "tool", tool_call_id: call.id, content: JSON.stringify({ diagnostic: "success", value: "Tool execution round trip confirmed." }) }
    ],
    tools: [tool],
    tool_choice: "auto",
    max_tokens: 160,
    temperature: 0
  });

  const finalMessage = second?.choices?.[0]?.message;
  if (typeof finalMessage?.content !== "string" || !finalMessage.content.trim()) {
    console.log("RESULT: TOOL_CALL_SUPPORTED_BUT_ROUND_TRIP_UNCONFIRMED");
    console.log("Second response did not contain a normal text answer.");
    console.log("Second message keys:", Object.keys(finalMessage || {}).join(", ") || "none");
    process.exit(1);
  }

  console.log("RESULT: FULL_TOOL_CALL_ROUND_TRIP_CONFIRMED");
  console.log("Praxiom accepted the tool result and produced a final text response.");
  console.log("No real app data or external actions were accessed.");
} catch (error) {
  console.error("RESULT: PROBE_FAILED");
  console.error(error?.message || "Unknown provider error.");
  process.exit(1);
}
