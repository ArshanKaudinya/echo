# Echo: notes for AI agents

Echo is a mobile-first voice AI tutor for Indian school students. Teachers record classes, which are transcribed and embedded; students ask doubts by voice and get answers anchored to their teacher's lectures. The product spec is `../docs/SPEC.md` (outside this repo). Progress is tracked in `docs/PROGRESS.md`.

This is Next.js 16, which differs from older versions: read `AGENTS.md` and the guides in `node_modules/next/dist/docs/` before writing Next.js code.

## Hard rules

- From a clean clone with no `.env`, `docker compose up --build` must start everything and show the main screen at http://localhost:3000.
- The Docker build needs no database and no keys. Pages that read data render dynamically, at request time.
- The app never crashes or blocks on a missing key. A feature that needs one shows a visible "key not set" message.
- The repo is public: never commit secrets. Only `.env.example` is committed.
- No sample or seed data in the shipped app. Test fixtures are fine.

## Stack

Next.js 16 App Router, React 19, TypeScript (strict, `noUncheckedIndexedAccess`), Tailwind CSS v4, zod 4, Postgres with pgvector through Drizzle ORM and node-postgres, Deepgram (speech-to-text), Google Gemini (language model and embeddings), S3-compatible or Vercel Blob audio storage, Vitest. One repo, one container (also deployed to Vercel), Node 24.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build (standalone) |
| `npm run typecheck` | `next typegen && tsc --noEmit` |
| `npm run lint` | ESLint with `--max-warnings=0` |
| `npm test` | Vitest (`*.test.ts` next to the code) |
| `npm run db:generate` | Generate a migration from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations over `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL` |
| `npm run smoke:db` | Round-trip insert, vector query and cleanup against `DATABASE_URL` |
| `npm run e2e:core` | Drives the core loop through the real endpoints of a running server (`E2E_BASE_URL`, default `http://localhost:3000`), then deletes what it created |

## Directory map

| Path | Contents |
| --- | --- |
| `src/app` | Pages, layouts and route handlers (`src/app/api/**/route.ts`) |
| `src/components` | Shared UI, e.g. `status-banner` |
| `src/contracts` | zod schemas for API shapes, closed enums, adapter interfaces |
| `src/db` | Drizzle schema (`schema.ts`) and lazy pool (`client.ts`) |
| `src/server/adapters` | Deepgram and Gemini behind the contract interfaces |
| `src/server/storage` | Lecture audio storage: S3-compatible, Vercel Blob or local disk |
| `src/server/auth` | Session cookie and session secret |
| `src/server/health` | Builds the `/api/health` response and the status banner data |
| `drizzle/` | Generated SQL migrations and drizzle-kit metadata |
| `scripts/` | `migrate.ts` (also bundled into the image) and `db-smoke.ts` |

## Conventions

- `src/contracts` is the single source of truth for API shapes and closed enums. Import from it; never redeclare a shape or enum elsewhere.
- Adapters return typed `AdapterResult`s and never throw on a missing key; they return `{ ok: false, reason: "key_not_set" }`.
- Read environment variables at call time, never at module load, so the build needs no env and tests can use `vi.stubEnv`.
- Pages read data at request time.
- `cacheComponents` is intentionally off. Cache Components forces a Suspense boundary around every session read and fails the build otherwise. Revisit when Next makes it the default.
- Schema changes go through `npm run db:generate` and a new migration. Never edit an applied migration.
- `EMBEDDING_DIMENSIONS` in `src/contracts/enums.ts` is tied to the `segments.embedding` vector column; changing it needs a migration and a matching embeddings model.
- Speech-to-text is Deepgram Nova-3 multilingual, replacing the "Wispr Flow API" named in the product spec.
- Gemini Embedding 2 merges several inputs into one vector, so the adapter embeds each text in its own request. Questions and lecture text use different prefixes; pass the right `EmbeddingPurpose`.
- Tests are DAMP: each test states its own inputs. Inject dependencies or use `vi.stubEnv`; no real network.
- DB-backed tests run only when `TEST_DATABASE_URL` points at a disposable, migrated Postgres (see `docs/PROGRESS.md`); never at Neon.
