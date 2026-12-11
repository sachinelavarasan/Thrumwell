# Thrumwell AI gateway

A small, stateless NestJS service that sits between the Thrumwell app and Google Gemini, so the Gemini API key never ships inside the app.

It has **no database, no user accounts and no storage**. Photos, notes and results only exist for the length of one request. Logs record method, route, status and duration, and nothing else.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | none | Liveness check |
| `GET` | `/privacy` | none | Privacy policy (HTML) |
| `POST` | `/api/ai/photo` | token* | `{ imageBase64, mimeType?, hint? }` → `{ analysis, model }` |
| `POST` | `/api/ai/item` | token* | `{ name, grams }` → `{ estimate, model }` |

\* Only when `GATEWAY_TOKEN` is set. The client then sends `Authorization: Bearer <token>`.

- Request and response shapes are the zod schemas in `@nutrisnap/shared` (`src/ai.ts`). The gateway validates Gemini's output against them, retries once with a stricter prompt, and otherwise returns `422 ANALYSIS_FAILED`.
- The app validates every response again.
- Errors look like `{ statusCode, code, message }`. The possible codes are `VALIDATION_FAILED`, `UNAUTHORIZED`, `TOO_MANY_REQUESTS`, `ANALYSIS_FAILED` and `AI_UNAVAILABLE`.

**Rate limits** apply per client IP and are held in memory, so they are per instance:

| Route | Per minute | Per hour |
| --- | --- | --- |
| Photo | 6 | 60 |
| Item | 20 | 300 |
| Everything else | 60 | 600 |

## Run

```bash
cp ../../.env.example .env    # set GEMINI_API_KEY (and optionally GATEWAY_TOKEN)
npm run dev                   # http://localhost:3000
```

The Android emulator reaches it at `http://10.0.2.2:3000`, which is the default `EXPO_PUBLIC_AI_GATEWAY_URL`.

## Test

```bash
npm test   # unit (Gemini mocked) + HTTP e2e (Gemini overridden); no network, no database
```

## Deploy

Any Node 22 host works. Build with `npm run build`, start with `node dist/main`.

- Set `NODE_ENV=production` and `GEMINI_API_KEY`. Setting a `GATEWAY_TOKEN` is strongly recommended, so other people can't spend your Gemini quota.
- It trusts one reverse proxy hop when working out client IPs for rate limiting.
