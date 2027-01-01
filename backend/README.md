# Praxi Intelligence Backend (Foundation)

This is a separate Node.js service for server-side communication between Praxi and Praxiom Cloud. The Android app must never contain the Praxiom API key.

## Current scope

- Local-only HTTP service, bound to `127.0.0.1` by default.
- `GET /health` reports whether a key is configured, never the key itself.
- `POST /api/chat` forwards a bounded user/assistant conversation to Praxiom's `praxiom` chat model and saves successful turns to the selected conversation.
- Authenticated conversation endpoints create, list, read, rename and delete a user's cloud conversations.
- Conversation metadata and ordered message documents are stored under the verified Firebase UID in Firestore.
- Server-side Praxi product instructions are added without replacing Praxiom's own identity.
- Basic request validation, request-size limits, local rate limiting, timeouts and safe error mapping.
- Firebase ID-token verification is required for chat requests.
- Per-user in-memory rate limiting is applied after authentication.
- No database-backed quotas, subscription enforcement or automatic app-data access yet.

## Requirements

Node.js 20.12 or newer.

## Run locally

From this folder:

1. Copy `.env.example` to `.env`.
2. Put your Praxiom Cloud key in `.env` after `PRAXIOM_API_KEY=`. Do not include quotes unless your key itself requires them.
3. Run `npm test`.
4. Run `npm start`.
5. Open `http://127.0.0.1:8787/health` to confirm the service is running.

Example chat request (does not contain your API key):

```bash
curl -X POST http://127.0.0.1:8787/api/chat \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Hello, Praxiom. This is a connection test for Praxi."}]}'
```

The client sends a `conversationId` and up to 12 recent user/assistant turns as `messages`. The backend stores only the new user turn and Praxiom reply, while the conversation's message history remains in Firestore. Conversation documents are scoped to the UID from the verified Firebase ID token. Firestore client rules can remain deny-all because the backend uses Firebase Admin.

## Security boundary

- Keep `.env` private. It is ignored by Git.
- Never put the API key in Android assets, JavaScript, Capacitor configuration, GitHub Actions logs or a mobile build.
- Set `PRAXIOM_API_KEY` and `FIREBASE_PROJECT_ID=praxi-591db` as private backend environment variables.
- Set `GOOGLE_APPLICATION_CREDENTIALS` to the path of the Firebase Admin service-account JSON secret file. Never commit that JSON file.
- Hosted requests to `POST /api/chat` must include `Authorization: Bearer <Firebase ID token>`. The server verifies the token and rate-limits by Firebase UID.
- CORS is not authentication. Add only the required app origins to `CORS_ORIGINS`.
- The initial per-user chat rate limit is held in memory and resets when the service restarts. Add durable quotas and subscription enforcement before public launch.
- CORS is disabled unless explicit origins are listed in `CORS_ORIGINS`. CORS is not authentication.
- Do not send the user's entire local Praxi database. A future context layer should select only relevant, consented summaries.

## Praxiom API

The gateway uses the documented OpenAI-compatible endpoint:

- Base URL: `https://cloud.praxiomai.io/v1`
- Chat endpoint: `POST /chat/completions`
- Model: `praxiom`

A successful live request uses Praxiom Cloud credit. Automated tests use a mocked provider and do not consume credit.
