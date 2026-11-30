# Echo: notes for AI agents

Echo is a mobile-first voice AI tutor for Indian school students. Teachers record classes, which are transcribed and embedded; students ask doubts by voice and get answers anchored to their teacher's lectures. The product spec is `../docs/SPEC.md` (outside this repo; never copy or quote it here). Progress is tracked in `docs/PROGRESS.md`, design decisions in `docs/DECISIONS.md`, request flows and the data model in `docs/ARCHITECTURE.md`, routes in `docs/API.md`.

This is Next.js 16, which differs from older versions: read `AGENTS.md` and the guides in `node_modules/next/dist/docs/` before writing Next.js code.

## Hard rules

- From a clean clone with no `.env`, `docker compose up --build` must start everything and show the main screen at http://localhost:3000, where an account can be created with email and password.
- Local runs use local services only: compose always uses its bundled Postgres and local disk, and `.env` points dev and scripts at that Postgres (`127.0.0.1:5433`). Neon and Vercel Blob are for the deployed app, configured in Vercel; `.env.neon` (git-ignored) is only for deliberate production runs.
- The Docker build needs no database and no keys. Pages that read data render dynamically, at request time.
- The app never crashes or blocks on a missing key. A feature that needs one shows a visible "key not set" message.
- The repo is public: never commit secrets. Only `.env.example` is committed.
- No sample or seed data in the shipped app. Test fixtures are fine.
- Agents and tests never write to Neon. Database tests use a disposable `TEST_DATABASE_URL`.

## Stack

Next.js 16 App Router, React 19, TypeScript (strict, `noUncheckedIndexedAccess`), Tailwind CSS v4, zod 4, Postgres with pgvector through Drizzle ORM and node-postgres, Deepgram with Sarvam Saaras as fallback (speech-to-text), Google Gemini (language model and embeddings), S3-compatible or Vercel Blob audio storage, Vitest. One repo, one container (also deployed to Vercel), Node 24.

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
| `npm run e2e:accounts` / `e2e:core` / `e2e:discard` / `e2e:auth` / `e2e:manage` / `e2e:review` | One scenario through the real endpoints of a running server (`E2E_BASE_URL`, default `http://localhost:3000`), then deletes what it created |
| `npm run e2e:all` | Every e2e scenario (`e2e:features` is an alias). The e2e scripts also use `DATABASE_URL` directly, so it must be the server's database |

## Directory map

| Path | Contents |
| --- | --- |
| `src/app` | Pages, layouts and route handlers (`src/app/api/**/route.ts`, with `*.db.test.ts` beside them); `page.tsx` is sign-in (`?next=` via `safe-next-path.ts`, `?expired=1`) and redirects by role; `manifest.ts`, `icon.svg`, `apple-icon.png` |
| `src/app/(student)` | Student screens: `/classes` (home), `/classes/[classId]` (lectures), `/classes/[classId]/lectures/[lectureId]` (player with clips, Start here strip, notebook transcript, ask bar, doubts panel with Ask · Mine here · Class · Practice, one practice card), `/classes/[classId]/doubts`, `/settings` (account, preferences, leave or join a class), `/join` (`?code=` names the class, or offers **Open class** to a member; `&next=` a class or lecture path of that class to land on after joining); `student-chrome.tsx`, `class-switcher.tsx` |
| `src/app/teach` | Teacher screens: `/teach` (home, class cards), `/teach/new`, `/teach/[classId]` (class page: lecture column with the class card and **New code**, doubts to take up in class), `/teach/[classId]/lectures/[lectureId]` (tabs in `?view=`: Needs a reply, Practice, Key moments, Transcript with Questions by minute in a disclosure; draft banner with coverage; rename, copy student link, unshare, discard), `/teach/[classId]/record` (chunked recorder, Mark moment, upload queue, IndexedDB pending chunks, sealed coverage review, wake lock) |
| `src/app/_shared` | Helpers both roles use: `class-label.ts` (`classLabel`, the one way to name a class), `format.ts` (clock, dates in Asia/Kolkata), `retry.ts`, `audio-capture.ts` (speech detector), `use-hold-to-talk.ts` |
| `src/app/call-api.ts` | `callApi`, the browser's fetch helper for Echo's routes; a 401 sends the browser to `/?expired=1` unless `onSessionExpiry` is `"report"` (the recorder) |
| `src/app/auth-api.ts` | The browser's calls to Better Auth (`/api/auth/*`): email sign-up and sign-in, sign-out |
| `src/proxy.ts` | Matches `/join` and `/classes/:path*`: sends a visitor without a session cookie to `/?next=<path>`, else passes the path on for `requireSession()`; never verifies the cookie |
| `src/components/ui` | Design-system building blocks (button, dropdown, menu, sheet, toast, segmented control, nav tabs, …); restyle only here |
| `src/components` | `app-header.tsx` (the one header), `account-menu.tsx`, `sign-out-button.tsx` (`useSignOut`), status banner ("Needs setup: …" in one line with a Details disclosure; every teacher screen, and sign-in only when the database isn't connected), notices (key not set, database unavailable) |
| `src/i18n` | `messages/<feature>.ts` copy catalogs (`{ en, hi }`), `useMessages()` for client components, `getMessages()` and `viewerLanguage()` for server ones |
| `src/contracts` | zod schemas for API shapes, closed enums and spec-visible constants (`enums.ts`), adapter interfaces |
| `src/db` | Drizzle schema (`schema.ts`) and lazy pool (`client.ts`) |
| `src/server/adapters` | Deepgram and Sarvam (`speech-to-text.ts` tries them in that order) and Gemini, behind the contract interfaces |
| `src/server/auth` | Better Auth config (`auth.ts`, Drizzle adapter, email and password only), `getSession`/`requireSession`, session secret |
| `src/server/classes` | Class creation, rename, join by code (`alreadyMember`), leave, class codes and rotating them (`rotateClassCode`), `findAccessibleClass` |
| `src/server/doubts` | Class doubts on a lecture (no author answer), votes, removal by the author or hiding by the teacher (`remove-doubt.ts`), teacher replies (`teacher-reply.ts`), `taught-by.ts` |
| `src/server/glossary` | Glossary extraction (after publish) and store, phonetic matcher (`match-glossary.ts`) that corrects question transcripts |
| `src/server/health` | Builds the `/api/health` response and the status banner data |
| `src/server/http` | `apiError`, `failureResponse`, `enforceRateLimit`, upload size checks, byte ranges, `Server-Timing` |
| `src/server/lectures` | Lecture queries, segment upload (per-attempt audio keys) and transcript lines, ending and sealing a recording, coverage against the sealed count, retranscribing failed parts, publish (gaps need `acceptGaps`), unpublish, rename, discard, ask counts per line |
| `src/server/questions` | Asking about a lecture (retrieval, prompt, parsing, abstain reasons, follow-ups limited to the parent's lines), the student's own questions with teacher replies, their outcomes and sharing them with the class |
| `src/server/practice` | Teach-back: the lecture's practice question and its revisions, students' tries per revision, teacher counts |
| `src/server/moments` | Key moments: mark, title (at most 3 titled), delete, list |
| `src/server/student` | Joined classes and class previews, student lecture lists, lecture view, audio chunks, listening progress (listened time apart from the resume position) |
| `src/server/teacher` | Teacher class cards (`listTeacherClassCards`, counts only), open class doubts, lecture list, lecture overview (started replays, audio, key moments), questions by minute, class doubts for teachers |
| `src/server/storage` | Lecture audio storage: S3-compatible, Vercel Blob or local disk; `deletion-queue.ts` queues files in the transaction that deletes their rows and drains them after the response |
| `src/server/deadline.ts` | The 55 s provider deadline the upload, retranscribe, ask and publish routes pass to the adapters |
| `src/server/users` | Preferences, speech-to-text language hints |
| `drizzle/` | Generated SQL migrations and drizzle-kit metadata |
| `scripts/` | `migrate.ts` (also bundled into the image) and `db-smoke.ts` |
| `scripts/e2e/` | End-to-end scenarios against a running server, and their harness |
| `scripts/visual/` | Screenshot tooling for visual checks against the design references, and the demo lecture `populate.ts` uploads (voiced by Sarvam Bulbul, `render-demo-lecture.ts`) |
| `public/icons/` | PWA icons for the manifest, rendered from `src/app/icon.svg` |

## Conventions

- `src/contracts` is the single source of truth for API shapes and closed enums. Import from it; never redeclare a shape or enum elsewhere.
- Spec-visible constants (top-k, chunk length, prompt and UI timings) live in `src/contracts/enums.ts`. Tuning constants (thresholds, timeouts, token caps, rate limits) live in the module that uses them.
- Adapters return typed `AdapterResult`s and never throw on a missing key; they return `{ ok: false, reason: "key_not_set" }`.
- Every completion request sets `maxOutputTokens`; thinking tokens count towards it.
- Read environment variables at call time, never at module load, so the build needs no env and tests can use `vi.stubEnv`.
- Pages read data at request time.
- UI work follows `docs/FRONTEND.md`: Server Components by default, building blocks from `src/components/ui`, Tailwind tokens from `src/app/globals.css` (no hex, no default palette), `cx` for class joining, and all copy in `src/i18n/messages`.
- `callApi` (`src/app/call-api.ts`) is the only way browser code calls Echo's routes. It never throws; `status: null` means the request never reached the server. Better Auth's `/api/auth/*` endpoints go through `src/app/auth-api.ts`, because they reply in Better Auth's error shape.
- Route handlers: session, role, `Id.safeParse` (an invalid id is 404), zod body, then work inside one `try` whose catch-all returns `failureResponse(scope, error)`.
- Routes that spend provider quota call `enforceRateLimit(name, subject)` after validation and access checks, before the work. It fails open.
- Work after the response uses `after()` from `next/server`. DB tests that import such a route stub it: `vi.mock("next/server", …, after: vi.fn())`.
- An expected conflict is 409 `conflict` with a message that says what to do; don't add finer error codes to `API_ERROR_CODES`.
- Stored audio is deleted only through `enqueueStorageDeletions`, called in the transaction that removes the rows pointing at it; never call storage's `delete` inside a transaction.
- A doubt's author is never selected out of the database; queries compare `author_id` with the viewer and return `postedByMe`.
- Teachers never see student names or ids: no teacher-facing contract has a student field.
- `cacheComponents` is intentionally off. Cache Components forces a Suspense boundary around every session read and fails the build otherwise. Revisit when Next makes it the default.
- Schema changes go through `npm run db:generate` and a new migration. Never edit an applied migration.
- `EMBEDDING_DIMENSIONS` in `src/contracts/enums.ts` is tied to the `segments.embedding` vector column; changing it needs a migration and a matching embeddings model.
- Speech-to-text is Deepgram Nova-3 multilingual, with Sarvam Saaras v4 (`codemix` mode) when Deepgram fails or has no key; both replace the "Wispr Flow API" named in the product spec. Sarvam takes at most 30 s of audio per request, so `RECORDING_CHUNK_MS` stays under it.
- Gemini Embedding 2 merges several inputs into one vector, so the adapter embeds each text in its own request. Questions and lecture text use different prefixes; pass the right `EmbeddingPurpose`.
- Tests are DAMP: each test states its own inputs. Inject dependencies or use `vi.stubEnv`; no real network.
- Multipart test requests must set a `content-length` header: upload routes refuse a request without one before reading the body.
- DB-backed tests run only when `TEST_DATABASE_URL` points at a disposable, migrated Postgres (see `docs/PROGRESS.md`); never at Neon.
- npm on macOS sometimes drops optional wasm packages from `package-lock.json`, which breaks `npm ci` in Docker. If that happens, regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
