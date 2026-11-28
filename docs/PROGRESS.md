# Progress

Current state of the `ui-rebuild` branch (the Lecture Replay rebuild), as of 2026-11-28. Flows and the data model are in [ARCHITECTURE.md](ARCHITECTURE.md), routes in [API.md](API.md), and the reasons behind them in [DECISIONS.md](DECISIONS.md).

## Done

### Platform

- **Scaffolding:** Next.js 16, strict TypeScript, Tailwind v4 with design tokens, ESLint, Vitest with jsdom component tests, Dockerfile and compose with bundled Postgres + pgvector, migrations on container start, a session secret kept on a Docker volume when none is set.
- **Schema:** migrations `0000`–`0004`. `0003` added transcript lines, listening progress, the doubt lifecycle, class subjects and student preferences, with a backfill for existing rows. `0004` dropped the retired features' tables and columns.
- **Contracts:** zod schemas for every API shape and server-rendered view, closed enums and constants (`src/contracts`).
- **Adapters:** Deepgram Nova-3 (`multi`) with language hints, glossary key terms and timed words; Gemini `gemini-3.5-flash-lite` for answers and glossaries and `gemini-embedding-2` (1536 dimensions) for embeddings. Each reports `key_not_set` without a key.
- **Storage:** S3-compatible, Vercel Blob (private) or local disk, served only through `/api/audio` with Range support.
- **Hardening:** rate limits on every route that spends provider quota (fail open), `Content-Length` checks before multipart bodies, database errors mapped to 503 and stale sessions to 401, `maxDuration` on provider routes, `Server-Timing` on transcribe and ask.
- **i18n:** every screen's copy in English and Hindi, by feature, checked by the typecheck.

### Teacher

- **Classes:** create a class with an optional subject; switch classes or add one from the class picker; the class code card for students to join.
- **Record:** topic, tap to record and stop, timer, level meter, wake lock, "Move the phone closer" after 10 s of quiet. 30 s chunks upload in the background with retry and backoff and wait in IndexedDB until the server has them. A live transcript fills in as parts are transcribed. After 4 failures on one part, "Finish without the last part(s)".
- **Review:** the full transcript, then **Share**, **Save as draft** or **Discard** (deletes the audio).
- **Lecture list:** newest first, with draft and recording states and how many doubts each got. A draft's banner shares it; an unfinished recording's banner finishes it.
- **Overview:** "N of M listened", the stuck-by-minute chart (with a visually hidden table), most-asked moments, and the class doubts checklist, sorted not-yet-taken-up first, with **Taken up in class**.
- **Transcript tab:** every line with its ask count; deep links to a line.

### Student

- **Join** by code on a first-run screen or in Settings.
- **Lecture list** across every joined class: subject filter, This week / Last week / Earlier, Continue card, New, progress and Done.
- **Lecture screen:** notebook transcript synced to the audio (highlighted line, auto-scroll), player with play/pause, back 10 s, speed and seek. Tap a line for **Play from here** or **Ask about this**; lines show how many classmates asked.
- **Asking:** type, or tap the mic and speak (Deepgram, glossary-corrected, editable). Quick asks "Explain this simply" and "Give me an example". Answers in English, Hinglish or Hindi, citing one line, with **Hear it from class**.
- **Outcome:** **Got it** or **Still unclear**; still unclear adds the doubt to the lecture's class doubts anonymously.
- **Class doubts:** classmates' doubts with Echo's answer and a vote button; the student's own doubts are left out.
- **My doubts:** every question across lectures, grouped by status, linking back to the line and the doubt.
- **Settings:** app language (English or Hindi), answer language (English, Hinglish, Hindi), text size (S, M, L), classes.
- **Layouts:** phone (full-screen lecture, bottom sheets), tablet (list + transcript), desktop (list + transcript + doubts panel).

## Verification

| Check | Result |
| --- | --- |
| `npm test` without a database (2026-11-28) | 578 tests in 85 files pass; 128 database-backed tests in 21 files skip |
| `npm test` with `TEST_DATABASE_URL` | The database suites cover upload and lines, retrieval, my questions, progress, audio chunks, student and teacher lecture lists, the lecture overview, the glossary store, rate limits, and the class, lecture, ownership, discard, progress, ask, outcome, vote, taken-up and preferences routes. Run them on a disposable database before shipping (below). |
| `npm run e2e:all` against a running server with real keys | Three scenarios: **core** (record two fixture parts, end, publish, save progress, ask about a line, still unclear, a second outcome refused, vote, unvote and revote, own-doubt vote refused, taken up twice, the question reads cleared, switch to Hinglish and ask again); **discard** (a draft and its audio deleted, a published lecture refused); **auth** (8 routes refuse signed-out requests, wrong roles get 403, outsiders and foreign lines get 404). Every reply is checked for leaked student ids, and everything created is deleted. |
| Visual checks | `scripts/visual/` screenshots each screen state at 375, 800 and 1280 px against reference shots of the design prototype, on a local `echo_visual` database filled through the real API. The last two commits fixed the differences found for student and teacher screens. See `scripts/visual/README.md`. |
| Gates before each commit | `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` |

## Testing with a database

DB-backed suites skip unless `TEST_DATABASE_URL` points at a migrated, disposable Postgres with pgvector, e.g.:

```sh
docker run -d --name echo-test-db -e POSTGRES_PASSWORD=test -p 54329:5432 pgvector/pgvector:pg17
DATABASE_URL=postgres://postgres:test@localhost:54329/postgres DATABASE_URL_UNPOOLED= npx tsx scripts/migrate.ts
TEST_DATABASE_URL=postgres://postgres:test@localhost:54329/postgres npm test
```

Never point it at Neon: the suites create and delete rows.

## Known gaps

- **JavaScript budget:** the student lecture route ships 206 KB gzipped against a 170 KB target. The fix (per-feature catalogs from the server, `zod/mini` in `callApi`) is deferred until after the demo; see [DECISIONS.md](DECISIONS.md#the-lecture-route-is-over-its-javascript-budget-knowingly).
- **Needs a phone:** seeking across chunks on Android Chrome and iPhone Safari, the mic and vibration, the Hindi UI and text sizes, IndexedDB resend after a reload, airplane mode while recording, the wake lock, and recording a real 5-minute class.
- **Background tabs:** browsers throttle timers, so a chunk recorded while the tab is hidden can run longer than 30 s, and some phones suspend recording. The teacher should keep the record screen open.
- **Untranscribed segments:** a segment whose transcription failed or had no key is transcribed again only if the same chunk is uploaded again. Its audio plays but it has no lines.
- **Thresholds need calibration** on real classes: the glossary matcher's scores (0.82, 0.88), the speech detector (level 0.08 for 150 ms), and the stuck chart's spill (0.35).
- **Gemini free tier:** rate limits apply per Google project, and free-tier content may be used by Google; a real pilot needs the paid tier.
- **Only Hindi:** the UI and answers support English and Hindi (and Hinglish). Other Indian languages are still detected by speech-to-text but get no hint, UI or answer language.
- **Lockfile on macOS:** npm sometimes drops optional wasm packages from `package-lock.json`, which breaks `npm ci` in Docker. Regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
