# Praxi Intelligence Backend (Foundation)

This is a separate Node.js service for server-side communication between Praxi and Praxiom Cloud. The Android app must never contain the Praxiom API key.

## Current scope

- Local-only HTTP service, bound to `127.0.0.1` by default.
- `GET /health` reports whether a key is configured, never the key itself.
- `POST /api/chat` forwards a bounded user/assistant conversation to Praxiom's `praxiom` chat model.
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

The client sends conversation turns as `messages`. For continuity, it must send the relevant previous user/assistant turns again with each request. This first version does not store conversations on the server.

## Security boundary

- Keep `.env` private. It is ignored by Git.
- Never put the API key in Android assets, JavaScript, Capacitor configuration, GitHub Actions logs or a mobile build.
- Set `PRAXIOM_API_KEY` and `FIREBASE_PROJECT_ID=praxi-591db` as private backend environment variables.
- Set `GOOGLE_APPLICATION_CREDENTIALS` to the path of the Firebase Admin service-account JSON secret file. Never commit that JSON file.
- Hosted requests to `POST /api/chat` must include `Authorization: Bearer <Firebase ID token>`. The server verifies the token and rate-limits by Firebase UID.
- CORS is not authentication. Add only the required app origins to `CORS_ORIGINS`.
- The initial per-user rate limit is held in memory and resets when the service restarts. Add durable quotas and subscription enforcement before public launch.
- CORS is disabled unless explicit origins are listed in `CORS_ORIGINS`. CORS is not authentication.
- Do not send the user's entire local Praxi database. A future context layer should select only relevant, consented summaries.

## Praxiom API

The gateway uses the documented OpenAI-compatible endpoint:

- Base URL: `https://cloud.praxiomai.io/v1`
- Chat endpoint: `POST /chat/completions`
- Model: `praxiom`

A successful live request uses Praxiom Cloud credit. Automated tests use a mocked provider and do not consume credit.

## Praxiom function-calling compatibility probe

The public Praxiom API pages confirm an OpenAI-compatible chat endpoint, but do not currently publish a clear tool/function-calling support matrix for the `praxiom` model. Do not assume compatibility from the request format alone.

A live, low-impact diagnostic is available:

```bash
npm run probe:tool-calling
```

Run it only in a trusted environment where `PRAXIOM_API_KEY` is already configured as a private environment variable. The probe sends one forced call to a harmless diagnostic function, validates the returned structured `tool_calls`, then sends a synthetic tool result back to test the complete round trip. It does not access Praxi data, perform external actions, or print the API key.

A successful result ends with `FULL_TOOL_CALL_ROUND_TRIP_CONFIRMED`. If the provider rejects the request, retain the HTTP status and safe error message for diagnosis. The request may consume a small amount of Praxiom Cloud credit. Automated tests do not run this live probe.
