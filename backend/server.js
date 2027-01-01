import http from "node:http";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const PRAXIOM_CHAT_URL = "https://cloud.praxiomai.io/v1/chat/completions";
const MAX_BODY_BYTES = 64 * 1024;
const MAX_MESSAGES = 12;
const MAX_TOTAL_MESSAGE_CHARS = 12000;
const MAX_OUTPUT_TOKENS = 300;
const REQUEST_TIMEOUT_MS = 45_000;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 8;

const PRAxi_DEVELOPER_INSTRUCTION = [
  "You are the intelligence engine inside Praxi, a personal digital companion.",
  "Remain Praxiom, with your own identity and values. Help the user thoughtfully and practically.",
  "Praxi is designed to support discipline, consistency, personal growth and spiritual growth.",
  "Do not claim to have read the user's app data unless it is explicitly included in the conversation.",
  "Do not invent goals, streaks, achievements, reminders or progress statistics.",
  "When app data is not provided, ask the user rather than guessing.",
  "Do not claim to have performed an action in Praxi. The app must handle actions separately.",
  "Be warm, clear, respectful and concise. Avoid pressure, shame and manipulative accountability."
].join(" ");

function requestedConversationTitle(text) {
  if (typeof text !== "string") return null;
  const patterns = [
    /\b(?:please\s+)?(?:rename|retitle)\s+(?:this\s+)?(?:particular\s+|current\s+|existing\s+)?(?:chat|conversation)(?:\s+(?:to|as))?\s*[:=-]?\s*["“]?(.+?)["”]?\s*[.!?]*$/i,
    /\b(?:change|update)\s+(?:this\s+)?(?:chat|conversation)(?:'s)?\s+(?:title|name)\s+(?:to|as)\s*["“]?(.+?)["”]?\s*[.!?]*$/i,
    /\bcall\s+(?:this\s+)?(?:chat|conversation)\s+["“]?(.+?)["”]?\s*[.!?]*$/i,
    /\bmake\s+(?:the\s+)?(?:chat|conversation)\s+(?:title|name)\s+["“]?(.+?)["”]?\s*[.!?]*$/i
  ];
  for (const pattern of patterns) {
    const match = text.trim().match(pattern);
    const title = match?.[1]?.trim().replace(/^["“”'’]+|["“”'’]+$/g, "").replace(/[.!?]+$/g, "").trim();
    if (title && title.length >= 2 && title.length <= 80) return title;
  }
  return null;
}

function cleanGeneratedTitle(value) {
  if (typeof value !== "string") return null;
  const title = value.trim().replace(/^["'“”]+|["'“”]+$/g, "").replace(/\s+/g, " ").replace(/[.!?]+$/g, "");
  if (title.length < 2 || title.length > 60) return null;
  return title;
}

function json(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Length": Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Request body is too large."), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON."), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES) {
    return "Send between 1 and 12 conversation messages.";
  }

  let totalChars = 0;
  for (const message of messages) {
    if (!message || !["user", "assistant"].includes(message.role)) {
      return "Only user and assistant messages are accepted from the app.";
    }
    if (typeof message.content !== "string" || !message.content.trim()) {
      return "Every message must contain non-empty text.";
    }
    totalChars += message.content.length;
  }

  if (totalChars > MAX_TOTAL_MESSAGE_CHARS) {
    return "Conversation is too long for this initial connection test.";
  }
  if (messages[messages.length - 1].role !== "user") {
    return "The latest conversation message must be from the user.";
  }
  return null;
}

function providerError(status, providerPayload) {
  const providerMessage = String(providerPayload?.error?.message || "").toLowerCase();

  if (status === 401 || status === 403) {
    return { status: 502, code: "PRAXIOM_AUTH_FAILED", message: "Praxiom Cloud rejected the backend API key. Check the key in the private backend environment." };
  }
  if (status === 402 || /insufficient|credit|balance/.test(providerMessage)) {
    return { status: 402, code: "PRAXIOM_CREDITS_REQUIRED", message: "Praxiom Cloud reports that this account needs more API credit." };
  }
  if (status === 429) {
    return { status: 429, code: "PRAXIOM_RATE_LIMITED", message: "Praxiom Cloud is rate-limiting requests. Please wait before trying again." };
  }
  if (status >= 500) {
    return { status: 502, code: "PRAXIOM_UNAVAILABLE", message: "Praxiom Cloud is temporarily unavailable. Please try again later." };
  }
  return { status: 502, code: "PRAXIOM_REQUEST_FAILED", message: "Praxiom Cloud could not complete the request. Check the backend log for its request ID." };
}

export function createPraxiServer({
  env = process.env,
  fetchImpl = fetch,
  now = Date.now,
  verifyIdToken,
  conversationStore
} = {}) {
  const rateBuckets = new Map();
  let firebaseAuth;
  let firebaseApp;
  let firestore;

  function getAdminApp() {
    if (!firebaseApp) {
      firebaseApp = getApps().find(item => item.name === "praxi-backend")
        || initializeApp({ credential: applicationDefault(), projectId: env.FIREBASE_PROJECT_ID }, "praxi-backend");
    }
    return firebaseApp;
  }

  function getConversationStore() {
    if (conversationStore) return conversationStore;
    if (!firestore) firestore = getFirestore(getAdminApp());
    return {
      async list(uid) {
        const snapshot = await firestore.collection("users").doc(uid).collection("praxiomConversations")
          .orderBy("updatedAt", "desc").limit(50).get();
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      },
      async create(uid) {
        const now = FieldValue.serverTimestamp();
        const ref = await firestore.collection("users").doc(uid).collection("praxiomConversations").add({
          title: "New chat", titleSource: "auto", createdAt: now, updatedAt: now, messageCount: 0
        });
        const saved = await ref.get();
        return { id: ref.id, ...saved.data() };
      },
      async get(uid, id) {
        const ref = firestore.collection("users").doc(uid).collection("praxiomConversations").doc(id);
        const doc = await ref.get();
        if (!doc.exists) return null;
        const messages = await ref.collection("messages").orderBy("messageIndex", "asc").limit(200).get();
        return { id: doc.id, ...doc.data(), messages: messages.docs.map(item => ({ id: item.id, ...item.data() })) };
      },
      async rename(uid, id, title) {
        const ref = firestore.collection("users").doc(uid).collection("praxiomConversations").doc(id);
        const doc = await ref.get();
        if (!doc.exists) return false;
        await ref.update({ title, titleSource: "manual", updatedAt: FieldValue.serverTimestamp() });
        return true;
      },
      async setAutoTitle(uid, id, title) {
        const ref = firestore.collection("users").doc(uid).collection("praxiomConversations").doc(id);
        const doc = await ref.get();
        if (!doc.exists || doc.data()?.titleSource === "manual") return false;
        await ref.update({ title, titleSource: "auto", updatedAt: FieldValue.serverTimestamp() });
        return true;
      },
      async delete(uid, id) {
        const ref = firestore.collection("users").doc(uid).collection("praxiomConversations").doc(id);
        const doc = await ref.get();
        if (!doc.exists) return false;
        const messages = await ref.collection("messages").get();
        const batch = firestore.batch();
        messages.docs.forEach(item => batch.delete(item.ref));
        batch.delete(ref);
        await batch.commit();
        return true;
      },
      async append(uid, id, userText, assistantText) {
        const ref = firestore.collection("users").doc(uid).collection("praxiomConversations").doc(id);
        const doc = await ref.get();
        if (!doc.exists) return false;
        const batch = firestore.batch();
        const messages = ref.collection("messages");
        const data = doc.data() || {};
        const currentCount = Number(data.messageCount) || 0;
        batch.set(messages.doc(), { role: "user", content: userText, messageIndex: currentCount + 1, createdAt: FieldValue.serverTimestamp() });
        batch.set(messages.doc(), { role: "assistant", content: assistantText, messageIndex: currentCount + 2, createdAt: FieldValue.serverTimestamp() });
        batch.update(ref, { updatedAt: FieldValue.serverTimestamp(), messageCount: currentCount + 2 });
        await batch.commit();
        return true;
      },
      async replaceLastAssistant(uid, id, userText, assistantText) {
        const ref = firestore.collection("users").doc(uid).collection("praxiomConversations").doc(id);
        const doc = await ref.get();
        if (!doc.exists) return false;
        const recent = await ref.collection("messages").orderBy("messageIndex", "desc").limit(2).get();
        if (recent.size !== 2) return false;
        const latest = recent.docs[0], preceding = recent.docs[1];
        if (latest.data()?.role !== "assistant" || preceding.data()?.role !== "user" || preceding.data()?.content !== userText) return false;
        const batch = firestore.batch();
        batch.update(latest.ref, { content: assistantText, createdAt: FieldValue.serverTimestamp() });
        batch.update(ref, { updatedAt: FieldValue.serverTimestamp() });
        await batch.commit();
        return true;
      },
      async import(uid, id, importedMessages) {
        const ref = firestore.collection("users").doc(uid).collection("praxiomConversations").doc(id);
        const doc = await ref.get();
        if (!doc.exists || (Number(doc.data()?.messageCount) || 0) > 0) return false;
        const batch = firestore.batch();
        const messages = ref.collection("messages");
        importedMessages.forEach((message, index) => {
          batch.set(messages.doc(), {
            role: message.role, content: message.content, messageIndex: index + 1,
            createdAt: FieldValue.serverTimestamp()
          });
        });
        const firstUser = importedMessages.find(message => message.role === "user");
        const title = firstUser ? firstUser.content.trim().replace(/\s+/g, " ").slice(0, 48) : "Imported conversation";
        batch.update(ref, {
          title: title || "Imported conversation", updatedAt: FieldValue.serverTimestamp(),
          messageCount: importedMessages.length
        });
        await batch.commit();
        return true;
      }
    };
  }

  async function authenticateRequest(req) {
    const authorization = req.headers.authorization || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return null;

    try {
      if (!firebaseAuth) firebaseAuth = getAuth(getAdminApp());
      const decoded = await firebaseAuth.verifyIdToken(match[1], true);
      return typeof decoded.uid === "string" && decoded.uid ? decoded.uid : null;
    } catch {
      return null;
    }
  }
  const allowedOrigins = String(env.CORS_ORIGINS || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  const server = http.createServer(async (req, res) => {
    const requestId = randomUUID();
    const origin = req.headers.origin;

    if (origin) {
      if (!allowedOrigins.includes(origin)) {
        json(res, 403, { error: { code: "ORIGIN_NOT_ALLOWED", message: "This origin is not allowed to use the Praxi backend." }, requestId });
        return;
      }
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url || "/", "http://127.0.0.1");

    if (req.method === "GET" && url.pathname === "/health") {
      json(res, 200, {
        status: "ok",
        service: "praxi-intelligence-backend",
        providerConfigured: Boolean(env.PRAXIOM_API_KEY),
        provider: "praxiom-cloud"
      });
      return;
    }

    const isChatRoute = req.method === "POST" && url.pathname === "/api/chat";
    const conversationMatch = url.pathname.match(/^\/api\/conversations(?:\/([^/]+)(?:\/(import))?)?$/);
    const isConversationRoute = Boolean(conversationMatch) && ["GET", "POST", "PATCH", "DELETE"].includes(req.method);
    if (!isChatRoute && !isConversationRoute) {
      json(res, 404, { error: { code: "NOT_FOUND", message: "Route not found." }, requestId });
      return;
    }

    if (!env.FIREBASE_PROJECT_ID) {
      json(res, 503, { error: { code: "AUTH_NOT_CONFIGURED", message: "Firebase authentication is not configured on the backend." }, requestId });
      return;
    }

    const userId = verifyIdToken
      ? await verifyIdToken(req.headers.authorization || "")
      : await authenticateRequest(req);
    if (!userId) {
      json(res, 401, { error: { code: "UNAUTHENTICATED", message: "Sign in to Praxi before using Praxiom." }, requestId });
      return;
    }

    if (isConversationRoute) {
      let store;
      try { store = getConversationStore(); } catch {
        json(res, 503, { error: { code: "STORAGE_UNAVAILABLE", message: "Conversation storage is not available right now." }, requestId });
        return;
      }
      const conversationId = conversationMatch[1];
      const conversationAction = conversationMatch[2];
      try {
        if (req.method === "GET" && !conversationId) {
          json(res, 200, { conversations: await store.list(userId) });
          return;
        }
        if (req.method === "POST" && !conversationId) {
          json(res, 201, { conversation: await store.create(userId) });
          return;
        }
        if (req.method === "GET" && conversationId) {
          const conversation = await store.get(userId, conversationId);
          if (!conversation) { json(res, 404, { error: { code: "CONVERSATION_NOT_FOUND", message: "That conversation could not be found." }, requestId }); return; }
          json(res, 200, { conversation });
          return;
        }
        if (req.method === "POST" && conversationId && conversationAction === "import") {
          const body = await readJsonBody(req);
          const imported = Array.isArray(body?.messages) ? body.messages : [];
          let totalChars = 0;
          const safeMessages = [];
          for (const message of imported) {
            if (!message || !["user", "assistant"].includes(message.role) || typeof message.content !== "string" || !message.content.trim()) {
              json(res, 400, { error: { code: "INVALID_IMPORT", message: "The saved conversation contains an unsupported message." }, requestId });
              return;
            }
            totalChars += message.content.length;
            safeMessages.push({ role: message.role, content: message.content.slice(0, 6000) });
          }
          if (!safeMessages.length || safeMessages.length > 60 || totalChars > MAX_TOTAL_MESSAGE_CHARS) {
            json(res, 400, { error: { code: "INVALID_IMPORT", message: "Only up to 60 saved messages and 12,000 characters can be imported at once." }, requestId });
            return;
          }
          if (typeof store.import !== "function" || !await store.import(userId, conversationId, safeMessages)) {
            json(res, 409, { error: { code: "IMPORT_NOT_AVAILABLE", message: "This conversation could not accept the saved messages." }, requestId });
            return;
          }
          json(res, 200, { ok: true, imported: safeMessages.length });
          return;
        }
        if (req.method === "PATCH" && conversationId && !conversationAction) {
          const body = await readJsonBody(req);
          const title = typeof body?.title === "string" ? body.title.trim().replace(/\s+/g, " ").slice(0, 80) : "";
          if (!title || title.length < 2) { json(res, 400, { error: { code: "INVALID_TITLE", message: "Enter a conversation title with at least two characters." }, requestId }); return; }
          const updated = await store.rename(userId, conversationId, title);
          if (!updated) { json(res, 404, { error: { code: "CONVERSATION_NOT_FOUND", message: "That conversation could not be found." }, requestId }); return; }
          json(res, 200, { ok: true, title });
          return;
        }
        if (req.method === "DELETE" && conversationId && !conversationAction) {
          const deleted = await store.delete(userId, conversationId);
          if (!deleted) { json(res, 404, { error: { code: "CONVERSATION_NOT_FOUND", message: "That conversation could not be found." }, requestId }); return; }
          json(res, 200, { ok: true });
          return;
        }
        json(res, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "That conversation operation is not supported." }, requestId });
      } catch {
        json(res, 500, { error: { code: "CONVERSATION_OPERATION_FAILED", message: "Could not complete that conversation action. Please try again." }, requestId });
      }
      return;
    }

    if (!env.PRAXIOM_API_KEY) {
      json(res, 503, { error: { code: "PROVIDER_NOT_CONFIGURED", message: "The backend has no Praxiom API key configured." }, requestId });
      return;
    }

    const clientKey = userId;
    const bucket = rateBuckets.get(clientKey) || { startedAt: now(), count: 0 };
    if (now() - bucket.startedAt >= RATE_WINDOW_MS) {
      bucket.startedAt = now();
      bucket.count = 0;
    }
    bucket.count += 1;
    rateBuckets.set(clientKey, bucket);
    if (bucket.count > RATE_LIMIT) {
      json(res, 429, { error: { code: "LOCAL_RATE_LIMITED", message: "Too many requests. Wait a minute before trying again." }, requestId });
      return;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      json(res, error.statusCode || 400, { error: { code: "INVALID_REQUEST_BODY", message: error.message || "Invalid request body." }, requestId });
      return;
    }

    const validationError = validateMessages(body?.messages);
    if (body?.retryAssistant === true &&
        (!Array.isArray(body.messages) || body.messages.length < 1 ||
         body.messages[body.messages.length - 1]?.role !== "user")) {
      json(res, 400, { error: { code: "INVALID_RETRY", message: "Only the most recent assistant response can be regenerated." }, requestId });
      return;
    }
    if (validationError) {
      json(res, 400, { error: { code: "INVALID_MESSAGES", message: validationError }, requestId });
      return;
    }

    let existingConversation = null;
    if (body?.conversationId) {
      if (typeof body.conversationId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(body.conversationId)) {
        json(res, 400, { error: { code: "INVALID_CONVERSATION_ID", message: "That conversation could not be opened." }, requestId });
        return;
      }
      try {
        existingConversation = await getConversationStore().get(userId, body.conversationId);
        if (!existingConversation) { json(res, 404, { error: { code: "CONVERSATION_NOT_FOUND", message: "That conversation could not be found." }, requestId }); return; }
      } catch {
        json(res, 503, { error: { code: "STORAGE_UNAVAILABLE", message: "Conversation storage is not available right now." }, requestId });
        return;
      }
    }

    const messages = [
      { role: "developer", content: PRAxi_DEVELOPER_INSTRUCTION },
      ...body.messages.map(({ role, content }) => ({ role, content }))
    ];

    let providerResponse;
    try {
      providerResponse = await fetchImpl(PRAXIOM_CHAT_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.PRAXIOM_API_KEY}`,
          "Content-Type": "application/json",
          "Idempotency-Key": randomUUID()
        },
        body: JSON.stringify({
          model: "praxiom",
          messages,
          max_tokens: MAX_OUTPUT_TOKENS,
          temperature: 0.7
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
    } catch (error) {
      const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
      json(res, 502, {
        error: {
          code: timedOut ? "PRAXIOM_TIMEOUT" : "PRAXIOM_CONNECTION_FAILED",
          message: timedOut ? "Praxiom Cloud took too long to respond." : "The backend could not reach Praxiom Cloud."
        },
        requestId
      });
      return;
    }

    let providerPayload;
    try {
      providerPayload = await providerResponse.json();
    } catch {
      providerPayload = null;
    }

    const providerRequestId = providerResponse.headers.get("x-praxiom-request-id") || undefined;

    if (!providerResponse.ok) {
      const mapped = providerError(providerResponse.status, providerPayload);
      // Never log credentials, prompts or provider response bodies.
      console.warn("[praxi-backend] Praxiom request failed", {
        requestId,
        providerRequestId,
        providerStatus: providerResponse.status,
        code: mapped.code
      });
      json(res, mapped.status, {
        error: { code: mapped.code, message: mapped.message },
        requestId,
        providerRequestId
      });
      return;
    }

    const reply = providerPayload?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      json(res, 502, {
        error: { code: "EMPTY_PROVIDER_RESPONSE", message: "Praxiom Cloud returned an empty or unexpected response." },
        requestId,
        providerRequestId
      });
      return;
    }

    if (body?.conversationId) {
      try {
        const store = getConversationStore();
        const lastMessage = body.messages[body.messages.length - 1];
        const saved = body.retryAssistant === true
          ? await store.replaceLastAssistant(userId, body.conversationId, lastMessage.content, reply.trim())
          : await store.append(userId, body.conversationId, lastMessage.content, reply.trim());
        if (!saved) throw new Error("Conversation could not be updated.");

        if (body.retryAssistant !== true) {
          const requestedTitle = requestedConversationTitle(lastMessage.content);
          if (requestedTitle) {
            await store.rename(userId, body.conversationId, requestedTitle);
          } else {
            const previousCount = Number(existingConversation?.messageCount) || 0;
            const shouldRefreshTitle = previousCount === 0 || (previousCount > 0 && previousCount % 8 === 0);
            if (shouldRefreshTitle && typeof store.setAutoTitle === "function") {
              try {
                const titleResponse = await fetchImpl(PRAXIOM_CHAT_URL, {
                  method: "POST",
                  headers: {
                    "Authorization": `Bearer ${env.PRAXIOM_API_KEY}`,
                    "Content-Type": "application/json",
                    "Idempotency-Key": randomUUID()
                  },
                  body: JSON.stringify({
                    model: "praxiom",
                    messages: [
                      { role: "developer", content: "Create a concise, useful title for this AI conversation. Identify its central topic from the conversation, not just the first sentence. Return only the title, with no quotation marks or explanation. Use 3 to 6 words, at most 60 characters." },
                      ...body.messages.map(({ role, content }) => ({ role, content }))
                    ],
                    max_tokens: 40,
                    temperature: 0.2
                  }),
                  signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
                });
                if (titleResponse.ok) {
                  const titlePayload = await titleResponse.json();
                  const generatedTitle = cleanGeneratedTitle(titlePayload?.choices?.[0]?.message?.content);
                  if (generatedTitle) await store.setAutoTitle(userId, body.conversationId, generatedTitle);
                }
              } catch {
                // Title generation is best-effort; a successful chat must remain successful.
              }
            }
          }
        }
      } catch {
        json(res, 503, { error: { code: body.retryAssistant === true ? "CONVERSATION_RETRY_SAVE_FAILED" : "CONVERSATION_SAVE_FAILED", message: "Praxiom replied, but the conversation could not be saved. Please try again." }, requestId, reply: reply.trim() });
        return;
      }
    }

    json(res, 200, {
      reply,
      conversationId: body?.conversationId || null,
      model: "praxiom",
      usage: providerPayload.usage || null,
      requestId,
      providerRequestId
    });
  });

  return server;
}

const isDirectRun = process.argv[1]
  && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isDirectRun) {
  const port = Number.parseInt(process.env.PORT || "8787", 10);
  const host = process.env.HOST || (process.env.RENDER ? "0.0.0.0" : "127.0.0.1");

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port.");
  }

  const server = createPraxiServer();
  server.listen(port, host, () => {
    console.log(`Praxi backend listening on http://${host}:${port}`);
    console.log("Health check: /health");
    console.log("Chat endpoint: POST /api/chat");
    if (host !== "127.0.0.1" && host !== "::1") {
      console.warn("WARNING: Backend is not loopback-only. Do not expose it publicly without real user authentication and abuse protection.");
    }
  });
}
