# Echo

Echo is a mobile-first voice AI tutor for Indian school students. Teachers record their classes; students ask doubts out loud, in the language they think in, and get answers anchored to the moment in their teacher's lecture that covered it.

## Run it

```sh
docker compose up --build
```

Then open http://localhost:3000. This works from a clean clone with no `.env`: compose starts a bundled Postgres with pgvector, the app container applies migrations on start, and every feature that needs an API key shows "key not set" until you add one. A status banner and `GET /api/health` show what is configured.

## Local development without Docker

Needs Node 24+ and a Postgres database with the `vector` extension available (Neon works). The compose database does not publish a port to the host.

```sh
npm install
cp .env.example .env      # set DATABASE_URL, add keys as needed
npm run db:migrate
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build (standalone output) and server |
| `npm run typecheck` | `next typegen` then `tsc --noEmit` |
| `npm run lint` | ESLint, zero warnings allowed |
| `npm test` | Vitest unit tests |
| `npm run db:generate` | Generate a new SQL migration in `drizzle/` from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` (reads `.env` if present) |
| `npm run smoke:db` | Insert a class, lecture and embedded segment, run a similarity query, then delete them |
| `npm run e2e:core` | With a server running, create a class, upload a recorded chunk, publish it, ask a question and print the grounded answer, then delete everything it created |

## Environment variables

Every variable is optional. Copy `.env.example` to `.env`; docker compose reads the same file.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Bundled Postgres under compose; unset otherwise | Postgres connection string the app uses. `neon deploy` writes Neon's pooled URL here. |
| `DATABASE_URL_UNPOOLED` | Falls back to `DATABASE_URL` | Direct connection used only for migrations. `neon deploy` writes it. |
| `SESSION_SECRET` | Random per process | Signs the session cookie. Unset means everyone is signed out on restart. |
| `DEEPGRAM_API_KEY` | | Speech-to-text (Deepgram, pre-recorded) |
| `DEEPGRAM_MODEL` | `nova-3` | Deepgram model |
| `DEEPGRAM_LANGUAGE` | `multi` | Deepgram language; `multi` handles English code-mixed with Indian languages |
| `GEMINI_API_KEY` | | Language model and embeddings (Google Gemini; free key at https://aistudio.google.com/apikey) |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` | Model that answers questions |
| `GEMINI_THINKING_LEVEL` | `low` | Thinking level for the chat model (`minimal`, `low`, `medium`, `high`, `xhigh`; support varies by model) |
| `GEMINI_EMBEDDINGS_MODEL` | `gemini-embedding-2` | Must accept `outputDimensionality: 1536` to fit `segments.embedding` |
| `AUDIO_STORAGE_DIR` | `./data/audio` (`/data/audio` in Docker, on the `audio` volume) | Where lecture audio is written when S3 is not configured |
| `S3_ENDPOINT` | | S3-compatible endpoint URL |
| `S3_REGION` | | Bucket region |
| `S3_BUCKET` | | Bucket name |
| `S3_ACCESS_KEY_ID` | | Access key |
| `S3_SECRET_ACCESS_KEY` | | Secret key |

## Use Neon instead of the bundled database

`neon deploy` writes `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) into `.env`. Docker compose interpolates `.env`, so the next `docker compose up` points the app at Neon (the bundled `db` container still starts, unused). Migrations run on every container start over `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL`; run them manually with `npm run db:migrate`. If migrations fail, the app starts anyway and `/api/health` reports the database as down.

## Store audio on Cloudflare R2 or S3

Set all five `S3_*` variables. For R2, `S3_ENDPOINT` is `https://<account-id>.r2.cloudflarestorage.com` and `S3_REGION` is `auto`. If only some are set, Echo falls back to the next storage option and the status banner shows a warning.

Storage is chosen in this order: complete `S3_*` variables, then Vercel Blob (`BLOB_READ_WRITE_TOKEN`, or OIDC with `BLOB_STORE_ID` on Vercel), then local disk.

## Deploy on Vercel

Live: https://echo-pi-eight.vercel.app

The Vercel project `echo` is linked to this GitHub repo: pushes to `main` deploy to production, other branches get preview URLs.

- `vercel.json` runs `npm run db:migrate` before `npm run build`, so a failing migration fails the deploy instead of shipping code against an old schema. Functions run in `sin1` (Singapore), next to the Neon database.
- Audio goes to a private Vercel Blob store (`echo-audio`, `sin1`) connected to the project. Files are served only through `/api/audio`.
- Production needs `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `SESSION_SECRET` (without a fixed secret, each function instance signs cookies differently and users get signed out). Add `DEEPGRAM_API_KEY` and `GEMINI_API_KEY` with `vercel env add <NAME> production --sensitive`, then redeploy.
- Preview deployments have no database variables, so they never migrate the production database; the status banner shows the database as not set.

## Health

`GET /api/health` always returns 200 with JSON (`HealthResponse` in `src/contracts/health.ts`): database status and hostname, active audio storage, whether each provider key is set, and whether the session secret is set. `ok` is true only when all of them are healthy. It never returns secrets. The compose healthcheck polls it.

## Architecture

1. One Next.js 16 App Router app, shipped as one container (standalone output) or deployed to Vercel; pages and route handlers live in `src/app`.
2. `src/contracts` holds zod schemas for every API shape and closed enum, shared by route handlers and UI.
3. Postgres 17 with pgvector through Drizzle ORM and node-postgres (`src/db`); `segments.embedding` is `vector(1536)` with an HNSW cosine index.
4. Migrations in `drizzle/` are generated by drizzle-kit and applied by `scripts/migrate.ts`, which the image bundles and runs from `docker-entrypoint.sh`.
5. Providers sit behind adapters in `src/server/adapters`: Deepgram Nova-3 multilingual for speech-to-text, Google Gemini for answers and embeddings.
6. Adapters return typed `AdapterResult`s; a missing key is a `key_not_set` result, never a crash.
7. Lecture audio goes through `src/server/storage`: S3-compatible storage when all five `S3_*` are set, else Vercel Blob when connected, else local disk.
8. Users sign in with a name and role; the session is a signed cookie (`src/server/auth`).
9. A lecture is recorded in 30-second chunks, each transcribed into a segment; publishing embeds the segments.
10. A student's question is embedded, matched against the class's nearest segments, and answered citing at most two of them, or marked not covered.

Steps 9 and 10 are the next milestone; see [docs/PROGRESS.md](docs/PROGRESS.md).
