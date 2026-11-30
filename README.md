# Echo

Echo turns every class into something an Indian school student can replay and question. The teacher records the lesson on a phone or laptop; Echo transcribes it in 25-second parts while the class goes on, and the teacher shares it when it's done. Students replay it as a notebook-style transcript that follows the audio, tap any line, and ask about it by typing or speaking. Echo answers in two or three sentences, only from that teacher's lecture, cites the line it used, and plays the teacher saying it. When it can't find the answer in the lecture's lines, Echo says so, and why, instead of answering. The teacher can mark up to three key moments, which students see as **Start here**.

**Still unclear** stays private; the student can try a simpler explanation or **Ask my class without my name**, which adds the doubt's wording to the lecture's class doubts; Echo's answer to them stays private. Classmates vote on the doubts they share. The teacher sees which doubts need a reply first, with the moment each is about, as counts and never names, and replies in Echo or marks them discussed in class; the reply reaches the student who asked and everyone who sees the doubt. A teacher can add one practice question per lecture; students try it before they see the teacher's answer. Students can use the whole app in Hindi and get answers in English, Hinglish or Hindi.

Live: https://echo.arshankaudinya.com

## Screens

### Students

| Screen | Path | What it does |
| --- | --- | --- |
| Sign in | `/` | What Echo does, an English/हिंदी toggle, then Sign in or Create account with email and password (name and Teacher or Student when creating). Signed-in visitors go to their home. A shared class or lecture link comes back after sign-in. |
| Join | `/join` | Join a class with its 6-character code. A teacher's invite link (`/join?code=…`, optionally `&next=` a lecture of that class) names the class and its teacher and asks for one tap, through sign-in if needed, then opens the class or that lecture. A student already in the class sees **Open class**. |
| Your classes | `/classes` | Home: one card per joined class with its lecture count, new lectures and a Continue link |
| Class | `/classes/[classId]` | That class's shared lectures: This week / Last week, Continue, New, how much was played, Done |
| Lecture | `/classes/[classId]/lectures/[lectureId]` | **Start here** (the teacher's key moments and **Try this yourself**), transcript synced to the audio, player, **Play from here** and **Ask about this** on any line, the ask bar with a mic and an answer-language chip, the answer with the cited line and **Hear it from class** (or the reason Echo couldn't find it), **Got it** / **Still unclear**, **Try a simpler explanation**, **Ask my class without my name** and **Remove from class**, class doubts with votes and the teacher's replies, and **Try a new example** |
| My doubts | `/classes/[classId]/doubts` | Every question in that class across all lectures, grouped into In class doubts, Answered and Done (understood or taken up in class), with **Your teacher replied** where there is a reply, linked back to its line |
| Settings | `/settings` | Account and sign out, app language, answer language, text size, your classes with **Leave**, and joining another |

Inside a class, the header's class switcher moves to another class and keeps the section (Lectures or My doubts); its last option is **Join a class**. "Echo" at the top left goes home.

### Teachers

| Screen | Path | What it does |
| --- | --- | --- |
| Your classes | `/teach` | Home: one card per class with its code and counts of students, lectures and open doubts, plus **New class** |
| New class | `/teach/new` | Name and optional subject |
| Class | `/teach/[classId]` | Lecture list with doubt counts, Record, **Edit** (rename the class or change its subject), the class code with **Share invite link**, **Copy code**, **Show to class** (large, for a projector) and **New code** (the old one stops working), and doubts to take up in class |
| Record | `/teach/[classId]/record` | Record with **Mark moment**, live transcript, then a review of parts received, missing, without captions and with no speech, with **Retry captions**, and **Share** (confirming any gaps), **Save as draft** or **Discard** |
| Lecture | `/teach/[classId]/lectures/[lectureId]` | How many students started replaying it, then tabs: **Needs a reply** (class doubts by votes with their moment, **Listen**, **Reply**, **Discussed in class** and **Hide**), **Practice** (the question and counts of tries), **Key moments** (title, rename or delete), and **Transcript** (every line with how often it was asked about, **Make a key moment**, and **Questions by minute**). The ⋯ menu renames the lecture; for a shared lecture it copies the student link or unshares it, and for a draft it discards it. |

The class switcher keeps Lectures or Record when moving to another class; its last option is **+ New class**.

Teachers never see who asked anything.

## Quick start

```sh
docker compose up --build
```

Then open http://localhost:3000. This works from a clean clone with no `.env` and no keys:

- compose starts Postgres 17 with pgvector (`db`) and the app (`app`); the app applies migrations on start;
- create an account on the sign-in page with any email and password; accounts are stored in that local Postgres;
- without `SESSION_SECRET`, the entrypoint generates one once and keeps it on the `secrets` volume, so sessions survive restarts;
- every feature that needs an API key shows "key not set" until you add it. The status banner (on teacher screens, and on sign-in when the database is down) and `GET /api/health` show what is configured.

To turn on transcription and answers, copy `.env.example` to `.env`, set `DEEPGRAM_API_KEY` (or `SARVAM_API_KEY`) and `GEMINI_API_KEY`, and run `docker compose up --build` again. Compose reads provider keys from `.env`, but always uses its own Postgres and local disk: local runs never touch Neon or Vercel Blob.

### Local development

You need Node 24 and Docker. The compose database is published on `127.0.0.1:5433`, which `.env.example`'s `DATABASE_URL` points at.

```sh
npm install
cp .env.example .env      # add provider keys as needed
docker compose up -d db
npm run db:migrate
npm run dev
```

Neon is for the deployed app only. Keep its URLs out of `.env`; for a deliberate production run, such as e2e against the live site, put them in the git-ignored `.env.neon` and pass `--env-file=.env.neon`.

## Stack

One Next.js 16 App Router app (React 19, TypeScript, Tailwind CSS v4, zod 4), shipped as one container or deployed to Vercel. Postgres 17 with pgvector through Drizzle ORM. Deepgram Nova-3 for speech-to-text, with Sarvam Saaras v4, built for Indian languages and Hinglish, as the fallback; both in place of the Wispr Flow API the product brief named. Google Gemini for answers, glossaries and embeddings. Lecture audio on S3-compatible storage, Vercel Blob or local disk. Vitest, Testing Library and Playwright for tests and visual checks.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Next.js dev server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build (standalone output) and server |
| `npm run typecheck` | `next typegen`, then `tsc --noEmit` |
| `npm run lint` | ESLint with zero warnings allowed |
| `npm test` | Vitest, once. Database suites skip unless `TEST_DATABASE_URL` is set (see [docs/PROGRESS.md](docs/PROGRESS.md#testing-with-a-database)) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run db:generate` | Generate a SQL migration in `drizzle/` from `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations over `DATABASE_URL_UNPOOLED`, falling back to `DATABASE_URL` (reads `.env` if present) |
| `npm run build:migrate` | Bundle `scripts/migrate.ts` into `dist/migrate.cjs`; the Docker image runs it on start |
| `npm run smoke:db` | Against `DATABASE_URL`: insert a class, lecture and embedded segment, run a similarity query, delete them |
| `npm run e2e:core` | Record, publish, ask about a line, still unclear, vote, taken up in class, Hinglish |
| `npm run e2e:discard` | Discard a draft with its audio; a shared lecture can't be discarded |
| `npm run e2e:auth` | Signed-out, wrong-role and other-class requests are refused |
| `npm run e2e:manage` | Rename a class and a lecture, join twice (`alreadyMember`), unshare and share again with the student's question kept, leave the class |
| `npm run e2e:review` | The second review: a private answer never reaches another student, remove and hide, a teacher reply reaches the author, practice revisions, publishing with gaps, code rotation, key moments, follow-ups |
| `npm run e2e:all` | Every scenario, including `e2e:accounts` (`e2e:features` is an alias) |

The e2e scripts call the server at `E2E_BASE_URL` (default `http://localhost:3000`), which needs a real speech-to-text key (Deepgram or Sarvam) and a Gemini key. They also connect to `DATABASE_URL` directly to read lines and delete the users they created, so it must be the server's database. Every row they create is named with an `e2e-` run prefix and deleted afterwards.

## Environment variables

Every variable is optional. Copy `.env.example` to `.env`; docker compose reads the same file.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Always the bundled Postgres under compose; `.env.example` points dev at it | Postgres connection string the app uses; Neon only in Vercel |
| `DATABASE_URL_UNPOOLED` | Falls back to `DATABASE_URL` | Direct connection used only for migrations |
| `SESSION_SECRET` | See below | Better Auth's secret for sessions |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Where Echo is served, for sign-in redirects; production sets `https://echo.arshankaudinya.com` |
| `DEEPGRAM_API_KEY` | | Speech-to-text, tried first |
| `DEEPGRAM_MODEL` | `nova-3` | Deepgram model |
| `DEEPGRAM_LANGUAGE` | `multi` | Deepgram language; `multi` handles English code-mixed with Indian languages |
| `SARVAM_API_KEY` | | Speech-to-text when Deepgram fails or has no key |
| `SARVAM_STT_MODEL` | `saaras:v4` | Sarvam model |
| `SARVAM_STT_MODE` | `codemix` | Hindi in Devanagari, English words in English; `transcribe`, `verbatim` or `translit` also work |
| `GEMINI_API_KEY` | | Language model and embeddings (free key at https://aistudio.google.com/apikey) |
| `GEMINI_CHAT_MODEL` | `gemini-3.5-flash-lite` | Model that answers questions and builds glossaries |
| `GEMINI_THINKING_LEVEL` | `low` | `minimal`, `low`, `medium`, `high` or `xhigh` (support varies by model) |
| `GEMINI_EMBEDDINGS_MODEL` | `gemini-embedding-2` | Must accept `outputDimensionality: 1536` to fit the `vector(1536)` columns |
| `AUDIO_STORAGE_DIR` | `./data/audio` (`/data/audio` in Docker, on the `audio` volume) | Where audio goes when neither S3 nor Vercel Blob is configured |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | | S3-compatible storage; used only when all five are set |
| `BLOB_READ_WRITE_TOKEN` | | Vercel Blob token, for a Blob store outside Vercel |
| `BLOB_STORE_ID` | | Vercel Blob store id. On Vercel, a connected store sets it and Echo authenticates with the deployment's OIDC token. Not passed through by compose. |

Used only by scripts and tests: `E2E_BASE_URL` (default `http://localhost:3000`), `TEST_DATABASE_URL` (a disposable, migrated Postgres; never Neon) and `MIGRATIONS_DIR` (default `drizzle`). Set by Vercel itself, never locally: `VERCEL`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL` and `VERCEL_OIDC_TOKEN`.

### The session secret

- **Set:** every instance uses it for sessions. Production needs it.
- **Unset under Docker:** `docker-entrypoint.sh` generates one into `/data/secrets/session-secret` on the `secrets` volume. `docker compose down -v` deletes it, which signs everyone out.
- **Unset elsewhere** (`npm run dev`, `npm start`): a random secret per process, so a restart signs everyone out. The status banner says so.

Accounts persist: signing in again, on any device, finds the same classes and doubts. There is no password reset yet, because Echo has no email service.

## Deployment

- **Neon:** the deployed app's database. Its `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) are set in Vercel, never in `.env`. If migrations fail in the container, it exits and compose restarts it, so it never serves a schema behind the code; `/api/health` reports a schema that is behind.
- **Cloudflare R2 or S3:** set all five `S3_*` variables. For R2, `S3_ENDPOINT` is `https://<account-id>.r2.cloudflarestorage.com` and `S3_REGION` is `auto`. Storage is chosen in this order: complete `S3_*`, then Vercel Blob, then local disk; a partial S3 configuration shows a warning.
- **Vercel:** pushes to `main` deploy to production and other branches get previews. `vercel.json` runs `npm run db:migrate` before `npm run build`, so a failing migration fails the deploy; functions run in `sin1`, next to the Neon database. Audio goes to a private Vercel Blob store and is served only through `/api/audio`. Production needs `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `SESSION_SECRET`, `BETTER_AUTH_URL`, `DEEPGRAM_API_KEY` and `GEMINI_API_KEY`. Previews have no database variables, so they never migrate production.

`GET /api/health` always returns 200 with JSON (`HealthResponse` in `src/contracts/health.ts`): database status, active audio storage and how long the oldest audio file has waited for deletion, whether each provider key and the session secret are set, and `ok` when all are healthy. It never returns secrets. The compose healthcheck polls it.

## Documentation

| Doc | What it covers |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System diagram, request flows, data model, the player, anonymity, i18n, adapters, storage, rate limits and error mapping |
| [docs/API.md](docs/API.md) | Every API route: caller, contracts, errors |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Why things are the way they are, what was removed, and what isn't built |
| [docs/DEMO.md](docs/DEMO.md) | A two-minute demo script on a prepared lecture |
| [docs/PROGRESS.md](docs/PROGRESS.md) | What's done, how it was verified, known gaps, testing with a database |
| [docs/FRONTEND.md](docs/FRONTEND.md) | Rules for UI work |
| [CLAUDE.md](CLAUDE.md) | Directory map and conventions for contributors and coding agents |
