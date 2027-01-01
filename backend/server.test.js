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


test("conversation routes are authenticated and scoped to the verified user", async () => {
  const records = new Map();
  const store = {
    async list(uid) { return [...records.values()].filter(item => item.uid === uid).map(({ uid: _uid, ...item }) => item); },
    async create(uid) { const item = { id: "conversation-1", uid, title: "New chat", messages: [] }; records.set(item.id, item); return { id: item.id, title: item.title }; },
    async get(uid, id) { const item = records.get(id); return item && item.uid === uid ? { id, title: item.title, messages: item.messages } : null; },
    async rename(uid, id, title) { const item = records.get(id); if (!item || item.uid !== uid) return false; item.title = title; return true; },
    async delete(uid, id) { const item = records.get(id); if (!item || item.uid !== uid) return false; records.delete(id); return true; },
    async append(uid, id, userText, assistantText) { const item = records.get(id); if (!item || item.uid !== uid) return false; item.messages.push({ role: "user", content: userText }, { role: "assistant", content: assistantText }); return true; },
    async replaceLastAssistant(uid, id, userText, assistantText) {
      const item = records.get(id);
      if (!item || item.uid !== uid || item.messages.length < 2) return false;
      const last = item.messages[item.messages.length - 1], previous = item.messages[item.messages.length - 2];
      if (last.role !== "assistant" || previous.role !== "user" || previous.content !== userText) return false;
      last.content = assistantText; return true;
    }
  };
  await withServer({
    env: { FIREBASE_PROJECT_ID: "praxi-591db" },
    verifyIdToken: auth,
    conversationStore: store
  }, async base => {
    const createdResponse = await fetch(base + "/api/conversations", { method: "POST", headers: authHeaders, body: "{}" });
    assert.equal(createdResponse.status, 201);
    const created = (await createdResponse.json()).conversation;
    assert.equal(created.id, "conversation-1");

    const readResponse = await fetch(base + "/api/conversations/conversation-1", { headers: authHeaders });
    assert.equal(readResponse.status, 200);

    const renameResponse = await fetch(base + "/api/conversations/conversation-1", {
      method: "PATCH", headers: authHeaders, body: JSON.stringify({ title: "A better title" })
    });
    assert.equal(renameResponse.status, 200);
    assert.equal((await renameResponse.json()).title, "A better title");

    const stranger = await fetch(base + "/api/conversations/conversation-1", {
      headers: { "Authorization": "Bearer another-token" }
    });
    assert.equal(stranger.status, 401);

    const deleted = await fetch(base + "/api/conversations/conversation-1", { method: "DELETE", headers: authHeaders });
    assert.equal(deleted.status, 200);
    assert.equal(records.has("conversation-1"), false);
  });
});


test("chat regeneration replaces the last assistant response without duplicating the user turn", async () => {
  const record = { uid: "test-user", messages: [
    { role: "user", content: "Explain this again" },
    { role: "assistant", content: "First answer" }
  ] };
  const store = {
    async get(uid, id) { return uid === record.uid && id === "conv-retry" ? { id } : null; },
    async replaceLastAssistant(uid, id, userText, assistantText) {
      if (uid !== record.uid || id !== "conv-retry") return false;
      const last = record.messages.at(-1), previous = record.messages.at(-2);
      if (last.role !== "assistant" || previous.role !== "user" || previous.content !== userText) return false;
      last.content = assistantText; return true;
    }
  };
  const fetchImpl = async () => new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "A clearer answer." } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    fetchImpl, verifyIdToken: auth, conversationStore: store
  }, async base => {
    const response = await fetch(base + "/api/chat", {
      method: "POST", headers: authHeaders,
      body: JSON.stringify({ conversationId: "conv-retry", retryAssistant: true, messages: [{ role: "user", content: "Explain this again" }] })
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reply, "A clearer answer.");
    assert.deepEqual(record.messages, [
      { role: "user", content: "Explain this again" },
      { role: "assistant", content: "A clearer answer." }
    ]);
  });
});

test("chat saves successful user and assistant turns to the selected conversation", async () => {
  const saved = [];
  const store = {
    async get(uid, id) { return id === "conv-1" ? { id, title: "New chat" } : null; },
    async append(uid, id, userText, assistantText) { saved.push({ uid, id, userText, assistantText }); return true; }
  };
  const fetchImpl = async () => new Response(JSON.stringify({
    choices: [{ message: { role: "assistant", content: "Saved reply." } }]
  }), { status: 200, headers: { "Content-Type": "application/json" } });
  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    fetchImpl, verifyIdToken: auth, conversationStore: store
  }, async base => {
    const response = await fetch(base + "/api/chat", {
      method: "POST", headers: authHeaders,
      body: JSON.stringify({ conversationId: "conv-1", messages: [{ role: "user", content: "Remember this chat" }] })
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).conversationId, "conv-1");
    assert.deepEqual(saved, [{ uid: "test-user", id: "conv-1", userText: "Remember this chat", assistantText: "Saved reply." }]);
  });
});


test("local conversation import is validated and remains scoped to the signed-in user", async () => {
  let imported = null;
  const store = {
    async import(uid, id, messages) { if (uid !== "test-user" || id !== "conv-2") return false; imported = messages; return true; }
  };
  await withServer({
    env: { FIREBASE_PROJECT_ID: "praxi-591db" },
    verifyIdToken: auth,
    conversationStore: store
  }, async base => {
    const response = await fetch(base + "/api/conversations/conv-2/import", {
      method: "POST", headers: authHeaders,
      body: JSON.stringify({ messages: [
        { role: "user", content: "An earlier question" },
        { role: "assistant", content: "An earlier answer" }
      ] })
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).imported, 2);
    assert.deepEqual(imported, [
      { role: "user", content: "An earlier question" },
      { role: "assistant", content: "An earlier answer" }
    ]);
  });
});


test("chat rename requests become permanent manual titles instead of AI-generated titles", async () => {
  let manualTitle = null, generated = false;
  const store = {
    async get(uid, id) { return { id, messageCount: 0 }; },
    async append() { return true; },
    async rename(uid, id, title) { manualTitle = title; return true; },
    async setAutoTitle() { generated = true; return true; }
  };
  let providerCalls = 0;
  const fetchImpl = async () => {
    providerCalls++;
    return new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "I've renamed this conversation." } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    fetchImpl, verifyIdToken: auth, conversationStore: store
  }, async base => {
    const response = await fetch(base + "/api/chat", {
      method: "POST", headers: authHeaders,
      body: JSON.stringify({ conversationId: "conv-title", messages: [{ role: "user", content: "Please rename this particular chat to My 2027 Business Plan" }] })
    });
    assert.equal(response.status, 200);
    assert.equal(manualTitle, "My 2027 Business Plan");
    assert.equal(generated, false);
    assert.equal(providerCalls, 1);
  });
});

test("new conversations receive an AI-generated title from the conversation context", async () => {
  let generatedTitle = null, providerCalls = 0;
  const store = {
    async get(uid, id) { return { id, messageCount: 0 }; },
    async append() { return true; },
    async setAutoTitle(uid, id, title) { generatedTitle = title; return true; }
  };
  const fetchImpl = async (_url, options) => {
    providerCalls++;
    const requestBody = JSON.parse(options.body);
    const isTitleRequest = requestBody.messages[0]?.content?.includes("Create a concise");
    return new Response(JSON.stringify({
      choices: [{ message: { role: "assistant", content: isTitleRequest ? "Planning a Small Business" : "Let's map out the idea." } }]
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  await withServer({
    env: { PRAXIOM_API_KEY: "secret-test-key", FIREBASE_PROJECT_ID: "praxi-591db" },
    fetchImpl, verifyIdToken: auth, conversationStore: store
  }, async base => {
    const response = await fetch(base + "/api/chat", {
      method: "POST", headers: authHeaders,
      body: JSON.stringify({ conversationId: "conv-auto-title", messages: [{ role: "user", content: "I want to start a small business selling handmade bags." }] })
    });
    assert.equal(response.status, 200);
    assert.equal(generatedTitle, "Planning a Small Business");
    assert.equal(providerCalls, 2);
  });
});
