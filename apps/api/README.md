# Thrumwell AI gateway

A small, stateless NestJS service that sits between the Thrumwell app and Google Gemini, so the Gemini API key never ships inside the app.

It has **no database, no user accounts and no storage**. Photos, notes and results only exist for the length of one request. Logs record method, route, status, duration, the app's version and the result of the app check, and nothing else.

## Endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | none | Liveness check |
| `GET` | `/privacy` | none | Privacy policy (HTML) |
| `GET` | `/api/ai/check` | token* | Is this access token accepted? Used by "Test connection" |
| `POST` | `/api/ai/photo` | token* | `{ imageBase64, mimeType?, hint? }` → `{ analysis, model }` |
| `POST` | `/api/ai/item` | token* | `{ name, grams }` → `{ estimate, model }` |

\* Only when `GATEWAY_TOKEN` or `GATEWAY_APP_TOKENS` is set. The client then sends `Authorization: Bearer <token>`.

## Who may call it

| Setting | What it is |
| --- | --- |
| `GATEWAY_TOKEN` | Your private token. Full access, no app check. Never ship it in the app |
| `GATEWAY_APP_TOKENS` | Tokens built into the public app (`EXPO_PUBLIC_AI_APP_TOKEN`), comma-separated. They can be read out of the app, so they only keep casual callers out |
| `PLAY_INTEGRITY_MODE` | `off` (default), `monitor` (log the result, refuse nobody) or `enforce` (refuse app requests Google can't vouch for) |
| `PLAY_SERVICE_ACCOUNT_JSON` | Key file of a service account in the Google Cloud project linked to the app in Play Console. Required for `monitor` and `enforce` |

- To replace an app token: add the new one next to the old, release the app with it, then remove the old one.
- The app sends Google's proof in `X-Integrity-Token`. It is tied to a SHA-256 of the request body and is refused after 5 minutes.
- Only installs from Google Play that include `@expo/app-integrity` can send a proof. Run `monitor` until the log shows mostly `ok`, then switch to `enforce`.
- `X-Thrumwell-Client: android/<version>` names the app in the logs. Anyone can send it, so access never depends on it.

- Request and response shapes are the zod schemas in `@nutrisnap/shared` (`src/ai.ts`). The gateway validates Gemini's output against them, retries once with a stricter prompt, and otherwise returns `422 ANALYSIS_FAILED`.
- The app validates every response again.
- Errors look like `{ statusCode, code, message }`. The possible codes are `VALIDATION_FAILED`, `UNAUTHORIZED`, `APP_NOT_VERIFIED`, `TOO_MANY_REQUESTS`, `ANALYSIS_FAILED` and `AI_UNAVAILABLE`.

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
