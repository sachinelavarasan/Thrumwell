# Thrumwell

Food-photo nutrition + gym tracker. Snap a meal → Gemini estimates the items and
macros → log it against calorie/macro goals, alongside workouts and bodyweight.

Monorepo (Turborepo + npm workspaces):

| Path | What |
| --- | --- |
| `apps/api` | NestJS 11 REST API (Postgres/Prisma, JWT + rotating refresh, Gemini, Cloudinary, SMTP) |
| `apps/mobile` | Expo SDK 57 app (expo-router, React Query) |
| `packages/shared` | zod schemas + inferred types shared by both apps |
| `packages/nutrition-core` | pure BMR/TDEE/target, macro rescale, MET calories, weekly check-in |
| `packages/tsconfig` | base tsconfigs |

See [ROADMAP.md](ROADMAP.md) for milestone-by-milestone status.

## Develop

Needs a local PostgreSQL 13+ (any install — Postgres.app, Homebrew, a container
you manage yourself). Point `DATABASE_URL` at it in the `.env` below.

```bash
npm install

cp .env.example apps/api/.env    # set DATABASE_URL + real GEMINI / CLOUDINARY / SMTP
cd apps/api && npx prisma migrate deploy && npm run db:seed && cd ../..

npm run dev                      # turbo: api (nest --watch) + packages --watch
cd apps/mobile && npx expo start # dev client (camera + secure-store need one)
```

`apps/mobile/.env` sets `EXPO_PUBLIC_AI_GATEWAY_URL`, the AI gateway for development (default: the live one).
Use `http://localhost:3000` with `adb reverse tcp:3000 tcp:3000`, or your machine's LAN IP.

## Quality gate

```bash
npx turbo run lint typecheck test     # all workspaces
cd apps/api && npm run test:e2e       # needs a local Postgres; DATABASE_URL in apps/api/.env.test
```

e2e mocks `MailService` in-process (`apps/api/test/fake-mail.ts`) — no mail
server required. CI (`.github/workflows/ci.yml`) runs the same against a
throwaway Postgres.

## Deploy (API)

```bash
cd apps/api
npm run build
npx prisma migrate deploy        # apply migrations to the target DATABASE_URL
npm run start:prod               # node dist/main
```

Required env: `DATABASE_URL`, `JWT_ACCESS_SECRET` (strong), `APP_PUBLIC_URL`,
`CORS_ORIGINS`, `SMTP_*` + `MAIL_FROM` (a verified sending domain with
SPF/DKIM), `GEMINI_API_KEY`, `CLOUDINARY_*`. Optional: `SENTRY_DSN`,
`SWAGGER_ENABLED=false`. Runs on any Node 22 host with a managed Postgres
(Neon / Railway / Render). Privacy policy is served at `GET /privacy`.

## Mobile release

EAS profiles live in `apps/mobile/eas.json`:

```bash
cd apps/mobile
eas build --profile development --platform ios   # dev client for a device
eas build --profile production --platform all    # store builds
```

Then TestFlight (iOS) / Play internal testing (Android). Fill Apple privacy
labels / Play Data Safety — the app collects photos + health data; the policy at
`${APP_PUBLIC_URL}/privacy` covers it.
