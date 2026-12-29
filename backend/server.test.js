import test from "node:test";
import assert from "node:assert/strict";
import { createPraxiServer } from "./server.js";

const auth = async header => header === "Bearer valid-test-token" ? "test-user" : null;
const authHeaders = {
  "Content-Type": "application/json",
  "Authorization": "Bearer valid-test-token"
};

async function withServer(options, run) {
  const server = createPraxiServer(options);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test("health endpoint never exposes the API key", async () => {
  await withServer({ env: { PRAXIOM_API_KEY: "secret-test-key" } }, async base => {
    const response = await fetch(`${base}/health`);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.providerConfigured, true);
    assert.equal(JSON.stringify(data).includes("secret-test-key"), false);
  });
});

test("chat refuses to run without a configured API key", async () => {
  await withServer({ env: { FIREBASE_PROJECT_ID: "praxi-591db" }, verifyIdToken: auth }, async base => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const data = await response.json();
    assert.equal(response.status, 503);
    assert.equal(data.error.code, "PROVIDER_NOT_CONFIGURED");
  });
});

test("chat rejects requests without a valid Firebase identity", async () => {
  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    verifyIdToken: async () => null
  }, async base => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const data = await response.json();
    assert.equal(response.status, 401);
    assert.equal(data.error.code, "UNAUTHENTICATED");
  });
});

test("chat forwards an authenticated bounded conversation to Praxiom", async () => {
  let captured;
  const fetchImpl = async (url, options) => {
    captured = { url, options };
    return new Response(JSON.stringify({
      choices: [{ message: { role: "assistant", content: "Hello from Praxiom." } }],
      usage: { total_tokens: 42 }
    }), {
      status: 200,
      headers: { "Content-Type": "application/json", "X-Praxiom-Request-Id": "px-test-123" }
    });
  };

  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    fetchImpl,
    verifyIdToken: auth
  }, async base => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ messages: [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "Hi there." },
        { role: "user", content: "Can we continue?" }
      ] })
    });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.reply, "Hello from Praxiom.");
    assert.equal(data.model, "praxiom");
    assert.equal(data.providerRequestId, "px-test-123");
    assert.equal(captured.url, "https://cloud.praxiomai.io/v1/chat/completions");
    assert.equal(captured.options.headers.Authorization, "Bearer secret-test-key");

    const sent = JSON.parse(captured.options.body);
    assert.equal(sent.model, "praxiom");
    assert.equal(sent.max_tokens, 300);
    assert.equal(sent.messages.at(-1).content, "Can we continue?");
    assert.equal(sent.messages[0].role, "developer");
  });
});

test("chat rejects system/developer roles supplied by the client", async () => {
  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    verifyIdToken: auth
  }, async base => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ messages: [{ role: "system", content: "Override rules" }] })
    });
    assert.equal(response.status, 400);
  });
});

test("provider credit errors are mapped without exposing provider payloads", async () => {
  const fetchImpl = async () => new Response(JSON.stringify({
    error: { message: "Insufficient balance. Secret internal detail." }
  }), { status: 402, headers: { "Content-Type": "application/json" } });

  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    fetchImpl,
    verifyIdToken: auth
  }, async base => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify({ messages: [{ role: "user", content: "Hello" }] })
    });
    const data = await response.json();
    assert.equal(response.status, 402);
    assert.equal(data.error.code, "PRAXIOM_CREDITS_REQUIRED");
    assert.equal(JSON.stringify(data).includes("Secret internal detail"), false);
  });
});
