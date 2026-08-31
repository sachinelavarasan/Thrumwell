# NutriSnap — Build Roadmap & Remaining Work

Food-photo nutrition + gym tracker. Monorepo (Turborepo + npm workspaces) ·
Expo mobile app · NestJS API · PostgreSQL/Prisma · Gemini Pro · Cloudinary ·
JWT auth with SMTP email verification.

Full design rationale: `~/.claude/plans/i-am-going-to-moonlit-nebula.md`.

---

## Current state (M0 — mostly done)

Done:
- Monorepo scaffolded at repo root: `apps/api`, `apps/mobile`, `packages/shared`,
  `packages/nutrition-core`, `packages/tsconfig`.
- npm workspaces + `turbo.json` pipelines (`build`, `dev`, `lint`, `typecheck`, `test`).
- Root `packageManager` pinned; `tsconfig.base.json`; `.oxlintrc.json`; `.gitignore`.
- `docker-compose.yml`: Postgres 16 on **host port 5433** (5432 was taken) + Mailpit
  (SMTP `1025`, web UI `http://localhost:8025`).
- `apps/api`: NestJS **v11** (v12 downgraded — ecosystem peers not ready), ESM, Vitest,
  oxlint. Deps for M1–M3 already installed (`@nestjs/config`, `@nestjs/jwt`,
  `@nestjs/passport`, `passport-jwt`, `argon2`, `nodemailer`, `@nestjs/throttler`,
  `helmet`, `nestjs-zod`, `@prisma/client`, `cloudinary`, `@google/genai`, `dotenv`).
- `apps/api/prisma/schema.prisma` — full schema (User, EmailVerificationToken,
  PasswordResetToken, RefreshToken, Profile, Goal, Meal, Workout, BodyweightEntry +
  enums). **Initial migration `..._init` applied** to the local DB. `prisma.config.ts`
  in place (replaces deprecated `package.json#prisma`).
- `apps/api/.env` created for local dev (gitignored). Template: root `.env.example`.
- `packages/nutrition-core` — **complete & tested (19 tests passing)**: `bmrMifflinStJeor`,
  `tdee`, `suggestTargets`, `rescaleItem`/`sumMacros`/`totalsRounded`, MET table +
  `estimateCaloriesBurned`, `weeklyWeightRate`/`weeklyCheckin`.
- `packages/shared` — **complete & tested (3 tests passing)**: zod schemas + inferred
  types for auth, profile/goals, meals (incl. `geminiFoodAnalysisSchema` = the Gemini
  `responseSchema`), workouts, bodyweight, Cloudinary signature.
- `apps/mobile`: Expo SDK 57 (expo-router, RN 0.86, React 19.2). `metro.config.js`
  for monorepo resolution; workspace packages consumed via a `react-native` export
  condition pointing at TS source. `app.json` rebranded to NutriSnap (`scheme: nutrisnap`).
  `expo lint` self-configured (eslint 9 + eslint-config-expo); `eslint.config.js`
  downgrades `react-hooks/set-state-in-effect` to warn. `expo-env.d.ts` committed on
  purpose (keeps cold `tsc` green).

### M0 loose ends (do first — small)

- [ ] **`apps/api` typecheck fails**: `test/app.e2e-spec.ts:4` imports `supertest/types`
      which no longer resolves. Fix: `import type { App } from 'supertest/types';` →
      `import type { App } from 'supertest';` (or drop the `App` generic). The Nest v12
      scaffold left this; we're on v11.
- [ ] Delete the leftover Nest scaffold sample (`app.controller.ts` / `.service.ts` /
      `.spec.ts` / `test/app.e2e-spec.ts`) once real modules land, or keep a trimmed
      health check.
- [ ] `npm install` prints `allow-scripts` warnings (sandbox). Verified harmless:
      Prisma engines present, `argon2` hashes/verifies at runtime. If a fresh machine
      hits missing native builds, run `npm rebuild argon2` / `npx prisma generate`.
- [ ] CI workflow: `npm ci` → `npx turbo run lint typecheck test`. Also run
      `npx prisma migrate deploy` against a throwaway Postgres for API e2e.
- [ ] EAS: `eas.json` with `development` / `preview` / `production` profiles; build a
      dev client for a real device (needed for camera + secure store).
- [ ] `git add -A && git commit` the initial monorepo (nothing committed yet).

---

## M1 — Auth + email verification

**API (`apps/api/src/`)**

- [ ] `config/env.schema.ts` — zod schema for all env vars; `ConfigModule.forRoot({
      isGlobal: true, validate })`. Typed `AppConfigService` or `ConfigService<Env, true>`.
- [ ] `prisma/prisma.service.ts` (`onModuleInit` → `$connect`) + `prisma/prisma.module.ts`
      (global).
- [ ] `common/` — `ZodValidationPipe` from `nestjs-zod` (global via `APP_PIPE`);
      `http-exception.filter.ts` (uniform error body `{ statusCode, code, message }`);
      `zod` DTO classes via `createZodDto` from `@nutrisnap/shared` schemas.
- [ ] `mail/mail.service.ts` — nodemailer transport from `SMTP_*`; `sendVerificationEmail`
      and `sendPasswordResetEmail`; simple HTML templates in `mail/templates/`.
      `mail/mail.module.ts` (global).
- [ ] `auth/` module:
  - `POST /auth/register` → create user (`argon2.hash`), `emailVerifiedAt = null`,
    create `EmailVerificationToken` (32 random bytes, store SHA-256 hash, TTL
    `EMAIL_VERIFICATION_TTL`), email `${APP_PUBLIC_URL}/verify?token=<raw>`.
  - `POST /auth/verify-email` `{ token }` → hash, look up unconsumed & unexpired,
    set `emailVerifiedAt`, mark consumed.
  - `POST /auth/resend-verification` `{ email }` → always 200 (no user enumeration);
    invalidate old tokens, issue+send a new one.
  - `POST /auth/login` `{ usernameOrEmail, password }` → verify hash; **reject with
    `403 EMAIL_NOT_VERIFIED`** if `emailVerifiedAt` null; else issue token pair.
  - `POST /auth/refresh` `{ refreshToken }` → hash-match against `RefreshToken`;
    if revoked/expired → revoke whole `familyId` (reuse detection) + 401; else
    rotate (revoke old, insert new, same `familyId`) and return new pair.
  - `POST /auth/logout` (auth) → revoke presented refresh token.
  - `POST /auth/logout-all` (auth) → revoke all user refresh tokens.
  - `POST /auth/forgot-password` `{ email }` → always 200; `PasswordResetToken`
    (TTL `PASSWORD_RESET_TTL`), email link.
  - `POST /auth/reset-password` `{ token, password }` → set new hash, revoke all
    refresh tokens.
  - `auth/jwt.strategy.ts` (Passport `jwt`, `JWT_ACCESS_SECRET`), `jwt-auth.guard.ts`
    global via `APP_GUARD`, `@Public()` decorator for the routes above.
  - `auth/token.service.ts` — access-JWT signing (`JWT_ACCESS_TTL`), refresh
    create/rotate/revoke helpers.
- [ ] `users/` — `GET /me` returns `AuthUser`; `DELETE /me` (cascade).
- [ ] `@nestjs/throttler` — global; tighter `@Throttle` on `register`, `login`,
      `forgot-password`, `resend-verification`.
- [ ] `main.ts` — `app.use(helmet())`, CORS from `CORS_ORIGINS`, global pipe/filter,
      `app.setGlobalPrefix('api')` (optional), listen on `PORT`.
- [ ] `app.module.ts` — wire Config, Prisma, Mail, Throttler, Auth, Users.

**Tests**

- [ ] Unit: `token.service` (rotation + reuse → family revoke), verification-token
      lifecycle, argon2 hash/verify.
- [ ] e2e (`vitest.config.e2e.ts`, disposable Postgres, `prisma migrate deploy`):
  1. register → verification email visible via Mailpit HTTP API
     (`GET http://localhost:8025/api/v1/messages`) → `verify-email` → login 200.
  2. login before verify → 403 `EMAIL_NOT_VERIFIED`.
  3. refresh rotates; replay old refresh token → all sessions revoked (401).
  4. forgot/reset → old refresh tokens dead, new password works.

**Mobile (`apps/mobile/src/`)** — read https://docs.expo.dev/versions/v57.0.0/ first

- [ ] `npx expo install expo-secure-store expo-linking` (linking already present).
- [ ] `api/client.ts` — `ky` instance, `EXPO_PUBLIC_API_URL`; request hook attaches
      in-memory access token; 401 → single `/auth/refresh` retry → else clear session
      + redirect to sign-in.
- [ ] `auth/session.ts` — access token in memory, refresh token in `expo-secure-store`;
      `signIn`/`signOut`/`restore`; React context + `useSession`.
- [ ] Routes: `app/(auth)/sign-in.tsx`, `sign-up.tsx`, `verify-notice.tsx`,
      `forgot-password.tsx`, `reset-password.tsx`; `app/verify.tsx` handles the
      `nutrisnap://verify?token=` deep link (+ web fallback).
- [ ] Route groups: `(auth)` vs `(app)`; redirect on auth state; `react-hook-form` +
      shared zod schemas for validation.

---

## M2 — Profile & Goals

- [ ] API `profile/` — `GET/PATCH /profile` (upsert `Profile`), `GET/PATCH /goals`
      (upsert `Goal`), `POST /goals/suggest` → uses `@nutrisnap/nutrition-core`
      `tdee` + `suggestTargets` from `suggestTargetsRequestSchema` body.
- [ ] Guard: most app routes should 409/428 until a profile+goal exist (or return
      `onboardingComplete` on `GET /me`).
- [ ] Mobile `app/(onboarding)/goals.tsx` — collect sex/age/height/weight/activity/
      goalType → call `/goals/suggest` → show editable targets → save. Editable later
      in Settings.
- [ ] Tests: nutrition-core already covered; API unit test that `/goals/suggest`
      matches nutrition-core output for a fixture profile.

---

## M3 — Food photo analysis (core feature)

- [ ] API `nutrition/gemini.service.ts` — `@google/genai` client (`GEMINI_API_KEY`,
      `GEMINI_MODEL`). `analyze(imageBytes, mimeType, hintText?)`:
  - system instruction (nutrition estimator; per-item; grams always; per-100g DB
    values then scale; low confidence for dark/ambiguous; set
    `lowConfidence`/`noFoodDetected`).
  - `config.responseMimeType = 'application/json'` + `responseSchema` mirroring
    `@nutrisnap/shared` `geminiFoodAnalysisSchema`.
  - parse → `geminiFoodAnalysisSchema.parse`; on failure ONE stricter retry
    ("return ONLY valid JSON…"); then `422`.
  - log `usageMetadata` token counts.
- [ ] API `meals/` module:
  - `POST /uploads/signature` → Cloudinary signed params (`folder: meals/<userId>`),
    signed with `CLOUDINARY_API_SECRET`; returns `CloudinarySignature`.
  - `POST /meals/analyze` `{ photoUrl, hintText? }` → fetch bytes from Cloudinary →
    `GeminiService.analyze` → return analysis (NOT persisted). `@Throttle` ~10/min/user.
  - `POST /meals` (`createMealSchema`) → compute totals with nutrition-core
    `totalsRounded`, persist.
  - `GET /meals` (`listMealsQuerySchema`, cursor pagination by `eatenAt`).
  - `PATCH /meals/:id`, `DELETE /meals/:id` (also `cloudinary.uploader.destroy`
    when `photoPublicId`). Ownership check on every route.
- [ ] Mobile: `npx expo install expo-camera expo-image-picker expo-image-manipulator`.
  - `app/analyze/camera.tsx` — capture / pick → `expo-image-manipulator` resize
    ~1024px, quality ~0.6 → `POST /uploads/signature` → direct upload to Cloudinary
    → `POST /meals/analyze`.
  - `app/analyze/review.tsx` — editable item list; edit grams → recompute via
    nutrition-core `rescaleItem`; add/remove items; `noFoodDetected` empty state;
    `lowConfidence` banner → `POST /meals`.
  - `components/ItemEditor.tsx`, `MealCard.tsx`.
  - `@tanstack/react-query` mutation; offline/timeout handling.
- [ ] Tests: `GeminiService` with `@google/genai` **mocked** — valid JSON passes;
      malformed → retry → 422; `noFoodDetected` path. e2e: analyze (fixture image +
      mocked Gemini) → schema-valid; `POST /meals` persists; other user gets 404.
- [ ] Manual: run the analyze path on 8–10 real photos (clear item / mixed plate /
      packaged / dark / non-food); tune the prompt.

---

## M4 — Diary + Today dashboard

- [ ] Mobile `app/(app)/index.tsx` (Today) — date selector; macro rings vs targets
      (`components/MacroRings.tsx`); net-calories tile (calories-out = 0 until M5);
      today's meals list.
- [ ] `app/(app)/diary.tsx` — infinite list grouped by day; edit/delete (reuse the
      Review component); "add food manually" (no photo) path.
- [ ] API: reuse `GET /meals` with `from`/`to` = day bounds. Optional
      `GET /days/:date` summary endpoint if client-side summing is slow.

---

## M5 — Workouts + calories out

- [ ] API `workouts/` — `POST/GET/PATCH/DELETE /workouts` (`createWorkoutSchema` /
      `updateWorkoutSchema`). Server recomputes authoritative `estCaloriesBurned` via
      nutrition-core `estimateCaloriesBurned` (needs latest bodyweight — fall back to
      `Goal.startWeightKg` or a sane default).
- [ ] Mobile `app/(app)/workouts.tsx` — log strength (exercise + sets/reps/weight) or
      cardio (activity + duration); built-in exercise list constant; show
      `estCaloriesBurned`; history list.
- [ ] Wire calories-out into Today's net-calories tile.
- [ ] Tests: nutrition-core MET already covered; API unit test recompute path.

---

## M6 — Progress, bodyweight, weekly check-in

- [ ] API `bodyweight/` — `POST/GET/DELETE /bodyweight`,
      `GET /bodyweight/series?from&to`.
- [ ] Mobile `app/(app)/progress.tsx` — `npx expo install` a chart lib
      (`react-native-gifted-charts`): bodyweight line + target line over program
      window; weekly avg calories/protein bars; strength progress (top-set weight for
      a chosen exercise over time). `components/WeightChart.tsx`.
- [ ] Weekly check-in screen — call nutrition-core `weeklyCheckin` on the last 7–14
      bodyweight points vs `goalType`; show suggested calorie nudge; accept →
      `PATCH /goals`.

---

## M7 — Hardening + beta release

- [ ] API: finalize `helmet`/CORS; audit `@nestjs/throttler` limits; `pino`
      structured logging (`nestjs-pino`); global exception filter polish; Sentry;
      Swagger only in dev.
- [ ] Deploy: Postgres (Neon / Railway / Render), API (Railway / Render / Fly.io via
      Dockerfile), prod SMTP (Resend / Postmark / SES) with verified domain +
      SPF/DKIM. Real `GEMINI_API_KEY`, Cloudinary creds, strong `JWT_ACCESS_SECRET`.
- [ ] Mobile: EAS production build; **TestFlight** + **Play internal testing**.
      Privacy policy page (photos + health data); fill Apple privacy labels / Play
      Data Safety.
- [ ] Accounts: Apple Developer ($99/yr), Google Play ($25 one-time), Cloudinary,
      Gemini API billing enabled, budget alerts.

---

## Handy commands

```bash
# infra
docker compose up -d          # Postgres :5433, Mailpit :1025 / UI :8025
docker compose down

# db
cd apps/api
npx prisma migrate dev        # after editing schema.prisma
npx prisma studio

# dev
npm run dev                   # turbo: api (nest --watch) + packages --watch
cd apps/api && npm run dev
cd apps/mobile && npx expo start

# quality (run before commit)
npx turbo run lint typecheck test
```

## Notes / decisions

- **Nest v11**, not v12 — `@nestjs/config` et al. don't declare v12 peer support yet.
  Revisit when the ecosystem catches up.
- Postgres is on **5433** locally (host 5432 was already bound).
- Workspace TS packages are consumed from **source** via a `react-native` export
  condition (mobile/Metro) and from `dist/` via `default` (API/Node) — so
  `turbo run build` must build `packages/*` before the API runs (`dependsOn: ["^build"]`
  already handles this).
- `expo-env.d.ts` is intentionally committed.
- Gemini model id lives in `GEMINI_MODEL` env — verify the current Pro multimodal id
  in Google AI Studio before M3.
