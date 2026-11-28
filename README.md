# Echo

Echo is a mobile-first voice tutor for Indian school students, built on their own teacher's lectures. The teacher records a class on their phone or laptop; Echo transcribes it in 30-second parts and indexes what was said. A student holds the mic and asks a doubt in whatever mix of English and their home language they think in, and hears a short answer drawn from that teacher's lecture, with a card that plays the exact moment it was explained. When the class never covered something, Echo says so and offers a textbook answer, clearly marked.

Live: https://echo-pi-eight.vercel.app

## Features

### For teachers

- **Record a class.** Type a topic and tap Start class. Timer, level meter, Pause and Resume, and the screen stays on. Every 30 seconds the recording is cut into a self-contained part that uploads in the background with retry and backoff. Parts are kept in the browser (IndexedDB) until the server has them, so a closed tab or lost connection doesn't lose them; reopening the record screen resends them. After 4 failed attempts on a part, "Finish without the last part(s)" ends the class while the upload keeps retrying. The bottom nav and header hide while recording so a stray tap can't stop it, and "Move the phone closer" appears after 10 seconds of quiet.
- **Review and publish.** End class opens the review screen: every part with its time, transcript and audio, each deletable. Publish makes the lecture visible to students.
- **Glossary.** After publishing, Echo picks out the lecture's subject terms ("Le Chatelier's principle", "Haber process") and lists them as "Terms Echo listens for". They help speech-to-text hear students and teachers correctly. Build glossary rebuilds them on demand.
- **Insights.** For each published lecture, a bar chart of student doubts per 5-minute stretch; tap a bar to see the answers Echo gave for that stretch. No student names appear anywhere a teacher can see.
- **FAQ drafts.** Draft FAQs writes up to 5 FAQs from the lecture's most-asked doubts, weighted by "Me too" taps and labelled "Asked by N students". Edit, Delete or Approve each one; approved FAQs are pinned to the class's Doubt Wall.
- **Edit answer.** Correct any answer Echo gave, from Insights or from the "Not covered in class" list on the class home. Echo uses the correction when a classmate asks something similar.
- **Doubt Wall moderation.** See every posted doubt with its "Me too" count, and remove any of them.

### For students

- **Join by code.** Type the 6-character code the teacher shares.
- **Hold to talk, in any language mix.** Hold the mic, speak, let go. A short vibration marks the start of recording. Echo understands English code-mixed with Hindi, Bengali, Tamil, Marathi, Telugu, Kannada or Gujarati. The heard text stays editable.
- **Home language.** Pick one home language (or English only) so speech-to-text listens for it alongside English.
- **Grounded spoken answers.** Answers of at most 60 words, in the question's own language mix, spoken aloud and shown as text. Reference cards (topic, date, time) play the lecture from that moment onward.
- **"This builds on…"** When an answer draws on an earlier day's class too, Echo says which one and shows both cards.
- **Follow-ups.** "Explain it more simply", "Give me an example" and "Go deeper" continue the same conversation.
- **Checked by your teacher.** Answers that used a teacher's correction carry a "Checked by your teacher" or "Your teacher's answer" badge.
- **Not from class.** If the lectures don't cover it, Echo says so and offers a textbook answer, badged "Not from class".
- **Did you mean.** When a heard word sounds equally like two glossary terms, Echo asks "Did you mean A or B?" before answering.
- **Spoken yes and no.** Echo's yes/no prompts accept a tap or a spoken reply ("yes", "haan", "nahi", "हाँ", "இல்லை" and more). Saying "galat" or "that's wrong" reopens the question for editing.
- **Anonymous Doubt Wall.** After each new question Echo offers to post it anonymously. Classmates tap "Me too"; the most shared doubts rise to the top, under the FAQs the teacher pinned.
- **Works on a patchy connection.** A question asked while offline shows "We'll send this when you're back online." and is sent when the connection returns.
- **Fallbacks.** After two unheard attempts, or without mic access, a text box appears. If the phone has no voice for the answer's language, Echo says so and the answer stays on screen.

## Run it with Docker

```sh
docker compose up --build
```

Then open http://localhost:3000. This works from a clean clone with no `.env`:

- compose starts a bundled Postgres 17 with pgvector (`db`) and the app (`app`);
- the app container applies migrations on start, then serves the app;
- without `SESSION_SECRET`, the entrypoint generates one once and keeps it on the `secrets` volume, so sessions survive restarts;
- every feature that needs an API key shows "key not set" until you add it. A status banner and `GET /api/health` show what is configured.

To add keys, copy `.env.example` to `.env`, fill in what you have, and run `docker compose up --build` again. Compose reads the same `.env`.

## Local development

You need Node 24 and a Postgres database with the `vector` extension available (Neon works). The compose database does not publish a port to the host.

```sh
npm install
cp .env.example .env      # set DATABASE_URL, add keys as needed
npm run db:migrate
npm run dev
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server on http://localhost:3000 |
| `npm run build` | Production build (standalone output) |
| `npm start` | Serve the production build |
| `npm run typecheck` | `next typegen`, then `tsc --noEmit` |
| `npm run lint` | ESLint with zero warnings allowed |
| `npm test` | Vitest, once. Database-backed suites skip unless `TEST_DATABASE_URL` is set (see [docs/PROGRESS.md](docs/PROGRESS.md#testing-with-a-database)) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run db:generate` | Generate a new SQL migration in `drizzle/` from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations over `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL` (reads `.env` if present) |
| `npm run build:migrate` | Bundle `scripts/migrate.ts` into `dist/migrate.cjs`; the Docker image runs it on start |
| `npm run smoke:db` | Against `DATABASE_URL`: insert a class, lecture and embedded segment, run a similarity query, delete them |
| `npm run e2e:core` | Against a running server: create a class, upload the fixture chunk, publish, join, ask, follow up, get a textbook answer, then delete everything it created |
| `npm run e2e:features` | Against a running server: glossary and home language, the conversation features (builds-on, follow-ups, textbook answers) and the teacher and community features (Doubt Wall, "Me too", Insights, FAQs, teacher corrections), then delete everything it created |

Both e2e scripts call the server at `E2E_BASE_URL` (default `http://localhost:3000`) and need real Deepgram and Gemini keys on that server. They also connect to `DATABASE_URL` directly, to delete the users they created and, in `e2e:features`, to backdate one lecture, so `DATABASE_URL` must point at the same database as the server. Every row they create is named with an `e2e-` run prefix.

## Environment variables

Every variable is optional. Copy `.env.example` to `.env`; docker compose reads the same file.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Bundled Postgres under compose; unset otherwise | Postgres connection string the app uses. `neon deploy` writes Neon's pooled URL here. |
| `DATABASE_URL_UNPOOLED` | Falls back to `DATABASE_URL` | Direct connection used only for migrations. `neon deploy` writes it. |
| `SESSION_SECRET` | See below | Signs the session cookie. |
| `DEEPGRAM_API_KEY` | | Speech-to-text (Deepgram, pre-recorded audio) |
| `DEEPGRAM_MODEL` | `nova-3` | Deepgram model |
| `DEEPGRAM_LANGUAGE` | `multi` | Deepgram language; `multi` handles English code-mixed with Indian languages |
| `GEMINI_API_KEY` | | Language model and embeddings (Google Gemini; free key at https://aistudio.google.com/apikey) |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` | Model that answers questions, builds glossaries and drafts FAQs |
| `GEMINI_THINKING_LEVEL` | `low` | Thinking level for the chat model: `minimal`, `low`, `medium`, `high` or `xhigh` (support varies by model) |
| `GEMINI_EMBEDDINGS_MODEL` | `gemini-embedding-2` | Must accept `outputDimensionality: 1536` to fit the `vector(1536)` columns |
| `AUDIO_STORAGE_DIR` | `./data/audio` (`/data/audio` in Docker, on the `audio` volume) | Where lecture audio is written when neither S3 nor Vercel Blob is configured |
| `S3_ENDPOINT` | | S3-compatible endpoint URL |
| `S3_REGION` | | Bucket region |
| `S3_BUCKET` | | Bucket name |
| `S3_ACCESS_KEY_ID` | | Access key |
| `S3_SECRET_ACCESS_KEY` | | Secret key |
| `BLOB_READ_WRITE_TOKEN` | | Vercel Blob token, for using a Blob store outside Vercel |
| `BLOB_STORE_ID` | | Vercel Blob store id. On Vercel, a connected store sets it and Echo authenticates with the deployment's `VERCEL_OIDC_TOKEN`. Not passed through by compose. |

Used only by scripts and tests:

| Variable | Default | Purpose |
| --- | --- | --- |
| `E2E_BASE_URL` | `http://localhost:3000` | Server the e2e scripts call |
| `TEST_DATABASE_URL` | | Disposable, migrated Postgres for the database-backed test suites. Never point it at Neon: the suites create and delete rows. |
| `MIGRATIONS_DIR` | `drizzle` | Folder `scripts/migrate.ts` reads migrations from |

### The session secret

- **Set:** every instance signs cookies with it. Production needs it.
- **Unset under Docker:** `docker-entrypoint.sh` generates a random secret once into `/data/secrets/session-secret` on the `secrets` volume and exports it, so sessions survive `docker compose restart`. `docker compose down -v` deletes the volume, which signs everyone out.
- **Unset elsewhere** (`npm run dev`, `npm start`): a random secret per process, so a restart signs everyone out. The status banner says so.

Sign-in has no password: each sign-in creates a new user. Signing out, or losing the secret, therefore loses access to that user's classes, which is why Sign out asks for confirmation.

## Use Neon instead of the bundled database

`neon deploy` writes `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) into `.env`. Docker compose interpolates `.env`, so the next `docker compose up` points the app at Neon (the bundled `db` container still starts, unused). Migrations run on every container start over `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL`; run them manually with `npm run db:migrate`. If migrations fail, the app starts anyway and `/api/health` reports the database as down.

## Store audio on Cloudflare R2 or S3

Set all five `S3_*` variables. For R2, `S3_ENDPOINT` is `https://<account-id>.r2.cloudflarestorage.com` and `S3_REGION` is `auto`. If only some are set, Echo falls back to the next storage option and the status banner shows a warning.

Storage is chosen in this order: complete `S3_*` variables, then Vercel Blob (`BLOB_READ_WRITE_TOKEN`, or OIDC with `BLOB_STORE_ID` on Vercel), then local disk.

## Deploy on Vercel

The Vercel project `echo` is linked to this GitHub repo: pushes to `main` deploy to production, other branches get preview URLs.

- `vercel.json` runs `npm run db:migrate` before `npm run build`, so a failing migration fails the deploy instead of shipping code against an old schema. Functions run in `sin1` (Singapore), next to the Neon database.
- Audio goes to a private Vercel Blob store (`echo-audio`, `sin1`) connected to the project. Files are served only through `/api/audio`.
- Production needs `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and `SESSION_SECRET` (without a fixed secret, each function instance signs cookies differently and users get signed out). Add `DEEPGRAM_API_KEY` and `GEMINI_API_KEY` with `vercel env add <NAME> production --sensitive`, then redeploy.
- Preview deployments have no database variables, so they never migrate the production database; the status banner shows the database as not set.

## Health

`GET /api/health` always returns 200 with JSON (`HealthResponse` in `src/contracts/health.ts`): database status and hostname, active audio storage, whether each provider key is set, and whether the session secret is set. `ok` is true only when all of them are healthy. It never returns secrets. The compose healthcheck polls it.

## Stack

One Next.js 16 App Router app (React 19, TypeScript, Tailwind CSS v4), shipped as one container or deployed to Vercel. Postgres 17 with pgvector through Drizzle ORM. Deepgram Nova-3 for speech-to-text; Google Gemini for answers, glossaries, FAQ drafts and embeddings. Lecture audio on S3-compatible storage, Vercel Blob or local disk.

## Documentation

| Doc | What it covers |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Request flows, data model, adapters, storage, sessions, rate limits and error mapping |
| [docs/API.md](docs/API.md) | Every API route: who may call it, request and response contracts, notable errors |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Why things are the way they are, and what was cut |
| [docs/DEMO.md](docs/DEMO.md) | A 4-minute walkthrough with a laptop and a phone |
| [docs/PROGRESS.md](docs/PROGRESS.md) | What exists, how it was verified, known issues, testing with a database |
| [CLAUDE.md](CLAUDE.md) | Directory map and conventions for contributors and coding agents |
