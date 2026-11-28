# Echo: notes for AI agents

Echo is a mobile-first voice AI tutor for Indian school students. Teachers record classes, which are transcribed and embedded; students ask doubts by voice and get answers anchored to their teacher's lectures. The product spec is `../docs/SPEC.md` (outside this repo; never copy or quote it here). Progress is tracked in `docs/PROGRESS.md`, design decisions in `docs/DECISIONS.md`, request flows and the data model in `docs/ARCHITECTURE.md`, routes in `docs/API.md`.

This is Next.js 16, which differs from older versions: read `AGENTS.md` and the guides in `node_modules/next/dist/docs/` before writing Next.js code.

## Hard rules

- From a clean clone with no `.env`, `docker compose up --build` must start everything and show the main screen at http://localhost:3000.
- The Docker build needs no database and no keys. Pages that read data render dynamically, at request time.
- The app never crashes or blocks on a missing key. A feature that needs one shows a visible "key not set" message.
- The repo is public: never commit secrets. Only `.env.example` is committed.
- No sample or seed data in the shipped app. Test fixtures are fine.
- Agents and tests never write to Neon. Database tests use a disposable `TEST_DATABASE_URL`.

## Stack

Next.js 16 App Router, React 19, TypeScript (strict, `noUncheckedIndexedAccess`), Tailwind CSS v4, zod 4, Postgres with pgvector through Drizzle ORM and node-postgres, Deepgram (speech-to-text), Google Gemini (language model and embeddings), S3-compatible or Vercel Blob audio storage, Vitest. One repo, one container (also deployed to Vercel), Node 24.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build (standalone) and server |
| `npm run typecheck` | `next typegen && tsc --noEmit` |
| `npm run lint` | ESLint with `--max-warnings=0` |
| `npm test` | Vitest (`*.test.ts` next to the code; `*.db.test.ts` need `TEST_DATABASE_URL`) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run db:generate` | Generate a migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations over `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL` |
| `npm run build:migrate` | Bundle `scripts/migrate.ts` to `dist/migrate.cjs` for the image |
| `npm run smoke:db` | Round-trip insert, vector query and cleanup against `DATABASE_URL` |
| `npm run e2e:core` | Core loop through the real endpoints of a running server (`E2E_BASE_URL`, default `http://localhost:3000`), then deletes what it created |
| `npm run e2e:features` | Every phase-2 feature the same way. Both e2e scripts also use `DATABASE_URL` directly, so it must be the server's database |

## Directory map

| Path | Contents |
| --- | --- |
| `src/app` | Pages, layouts and route handlers (`src/app/api/**/route.ts`, with `*.db.test.ts` beside them) |
| `src/app/call-api.ts` | `callApi`, the browser's only fetch helper |
| `src/app/classes` | Class list, create and join forms, `format.ts` (dates in Asia/Kolkata), `retry.ts` |
| `src/app/classes/retry.ts` | Client retry helpers: `retryDelayMs`, `waitForRetry` (wakes on `online`), `useOnline` |
| `src/app/classes/[classId]` | Class layout and nav, teacher and student homes, answer cards, home-language picker, `audio-capture.ts` (speech detector) |
| `src/app/classes/[classId]/ask` | Student conversation: hold-to-talk, speech output, yes/no replies, "Did you mean", builds-on, offline resend, lecture playback |
| `src/app/classes/[classId]/record` | Chunked recorder, upload queue, IndexedDB pending chunks, wake lock, level meter |
| `src/app/classes/[classId]/lectures/[lectureId]` | Review and publish screen; `insights/` holds the Insights page, FAQ cards and doubt chart |
| `src/app/classes/[classId]/doubts` | Doubt Wall page, "Me too" and remove buttons |
| `src/components` | Shared UI: `status-banner`, notices (key not set, database unavailable, wrong role), empty state, screen header, `refreshing-action`, styles |
| `src/contracts` | zod schemas for API shapes, closed enums and spec-visible constants (`enums.ts`), adapter interfaces |
| `src/db` | Drizzle schema (`schema.ts`) and lazy pool (`client.ts`) |
| `src/server/adapters` | Deepgram and Gemini behind the contract interfaces |
| `src/server/auth` | Session cookie signing and verification, session secret |
| `src/server/classes` | Class creation, join by code, class codes, `findAccessibleClass` |
| `src/server/doubts` | Doubt Wall queries: listing, posting, "Me too", removal |
| `src/server/faqs` | FAQ drafting prompt and parsing, FAQ store |
| `src/server/glossary` | Glossary extraction and store, phonetic matcher (`match-glossary.ts`) |
| `src/server/health` | Builds the `/api/health` response and the status banner data |
| `src/server/http` | `apiError`, `failureResponse`, `enforceRateLimit`, upload size checks, byte ranges, `Server-Timing` |
| `src/server/insights` | Doubt counts per 5-minute bucket |
| `src/server/lectures` | Lecture queries, segment upload, publish, segment deletion, audio keys, visibility |
| `src/server/questions` | Ask service, prompts, parsing, retrieval, teacher corrections, question log, teacher review lists |
| `src/server/storage` | Lecture audio storage: S3-compatible, Vercel Blob or local disk |
| `src/server/users` | Home-language profile |
| `drizzle/` | Generated SQL migrations and drizzle-kit metadata |
| `scripts/` | `migrate.ts` (also bundled into the image) and `db-smoke.ts` |
| `scripts/e2e/` | `harness.ts` (sign-in, clients, run and cleanup), scenarios (`core-loop.ts`, `glossary-language.ts`, `conversation.ts`, `teacher-community.ts`), the `features.ts` runner and `fixtures/lecture-chunk.m4a` |

## Conventions

- `src/contracts` is the single source of truth for API shapes and closed enums. Import from it; never redeclare a shape or enum elsewhere.
- Spec-visible constants (answer length, top-k, chunk length, prompt timings, FAQ limits) live in `src/contracts/enums.ts`. Tuning constants (thresholds, timeouts, token caps, rate limits) live in the module that uses them.
- Adapters return typed `AdapterResult`s and never throw on a missing key; they return `{ ok: false, reason: "key_not_set" }`.
- Every completion request sets `maxOutputTokens`; thinking tokens count towards it.
- Read environment variables at call time, never at module load, so the build needs no env and tests can use `vi.stubEnv`.
- Pages read data at request time.
- `callApi` (`src/app/call-api.ts`) is the only way browser code calls the API. It never throws; `status: null` means the request never reached the server.
- Route handlers: session, role, `Id.safeParse` (an invalid id is 404), zod body, then work inside one `try` whose catch-all returns `failureResponse(scope, error)`.
- Routes that spend provider quota call `enforceRateLimit(name, subject)` before the work. It fails open.
- Work after the response uses `after()` from `next/server`. DB tests that import such a route stub it: `vi.mock("next/server", …, after: vi.fn())`.
- A doubt's author is never selected out of the database; queries compare `author_id` with the viewer and return `postedByMe`.
- Teachers never see student names or ids: no teacher-facing contract has a student field.
- `cacheComponents` is intentionally off. Cache Components forces a Suspense boundary around every session read and fails the build otherwise. Revisit when Next makes it the default.
- Schema changes go through `npm run db:generate` and a new migration. Never edit an applied migration.
- `EMBEDDING_DIMENSIONS` in `src/contracts/enums.ts` is tied to the `segments.embedding` and `questions.embedding` vector columns; changing it needs a migration and a matching embeddings model.
- Speech-to-text is Deepgram Nova-3 multilingual, replacing the "Wispr Flow API" named in the product spec.
- Gemini Embedding 2 merges several inputs into one vector, so the adapter embeds each text in its own request. Questions and lecture text use different prefixes; pass the right `EmbeddingPurpose`.
- Tests are DAMP: each test states its own inputs. Inject dependencies or use `vi.stubEnv`; no real network.
- Multipart test requests must set a `content-length` header: upload routes refuse a request without one before reading the body.
- DB-backed tests run only when `TEST_DATABASE_URL` points at a disposable, migrated Postgres (see `docs/PROGRESS.md`); never at Neon.
- npm on macOS sometimes drops optional wasm packages from `package-lock.json`, which breaks `npm ci` in Docker. If that happens, regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
