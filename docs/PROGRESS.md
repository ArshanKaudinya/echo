# Progress

Current state of the `ui-rebuild` branch (the Lecture Replay rebuild), as of 2026-11-29. Flows and the data model are in [ARCHITECTURE.md](ARCHITECTURE.md), routes in [API.md](API.md), and the reasons behind them in [DECISIONS.md](DECISIONS.md).

## Real product wave (2026-11-29)

The gaps a real product needs and the Lecture Replay design left out.

### Shipped

- **Homes and routes:** `/classes` (student, a card per class) and `/teach` (teacher, class cards with counts only, from `listTeacherClassCards`). Student pages moved under `/classes/[classId]`: lectures, `lectures/[lectureId]` and `doubts`; `/lectures/**` and `/doubts` are gone. `/teach/[classId]` is a real class page. `/` redirects by role to the home, or to `/join` or `/teach/new` with no classes.
- **Header:** one `AppHeader` for both roles: "Echo" linking home, a class switcher that keeps the section (last option **Join a class** or **+ New class**), tabs from `sm`, and an account menu with name, role, Settings (students) and Sign out. New `ui/menu.tsx` building block.
- **Sign-in:** explains Echo ("How it works"), accepts `?next=` limited to `/join` links (`safe-next-path.ts`), and shows a notice after `?expired=1`. `callApi` sends a 401 to `/?expired=1`.
- **Join links:** `src/proxy.ts` sends signed-out `/join?code=` visitors through sign-in and back; `/join` prefills the code; join reports `alreadyMember`.
- **App identity:** Echo icon, `manifest.ts`, PWA icons, page titles with the `%s · Echo` template, `<html lang>` from the viewer.
- **Students:** leave a class from Settings (with a confirmation); Settings has an account card. A class the student hasn't joined shows a preview with **Join a class**. The status banner no longer shows to students.
- **Teachers:** rename a class and change its subject, share an invite link, copy the code, show the code large. On a lecture: rename, copy the student link, unshare (doubts, questions and progress kept) and discard a draft.
- **API:** `PATCH /api/classes/[classId]`, `DELETE /api/classes/[classId]/membership`, `PATCH /api/lectures/[lectureId]`, `POST /api/lectures/[lectureId]/unpublish`.
- **Landing in parallel:** loading skeletons, `error.tsx` and `not-found.tsx` that keep the header; player buffering and audio-error states; Hindi date formatting.

### Verification

| Check | Result |
| --- | --- |
| `npm test` without a database | 748 tests in 107 files pass; 166 database-backed tests skip |
| `npm test` with `TEST_DATABASE_URL` | All 914 tests in 135 files pass against a disposable pgvector Postgres. New suites: class rename, leave class, lecture rename, unpublish, teacher class cards, joined classes and previews, my questions by class. |
| `npm run e2e:all` | All four scenarios pass against a local production build with real keys and Neon; 83 replies checked, none carries a student id; Neon row counts identical before and after. New scenario **manage** (`npm run e2e:manage`): rename a class (code unchanged) and a lecture, join twice (`alreadyMember` false then true), unshare (unsharing again 409; the student's lecture GET and ask 404), share again and rate the earlier question, leave the class (lecture 404, leaving again 404). |
| Visual checks | Screenshots at 375 and 1280 of both roles' home, class, lecture, settings, join, not-found and skeleton states; a Playwright walk-through of a signed-out invite link through sign-in, join, class and home |
| `npm run typecheck`, `npm run lint`, `npm run build` | Pass; the build needs no environment. A clean clone with no `.env` starts under `docker compose up --build`, shows "key not set" for every provider, and redirects join links and sign-ins correctly |

### Known gaps

- **No `og:image`:** links shared in chat apps show the title and description without a preview image.
- **A stale or invalid cookie loses the join code:** the proxy only checks that the cookie exists, so an expired or wrongly signed cookie passes it; the page then redirects to sign-in without `next`, and the student must type the code.
- **Re-sharing resets `published_at`:** a lecture unshared and shared again shows under This week, and sorts as new, even if it was recorded weeks ago.

## Build and ops (review-fix wave, 2026-11-29)

- **Fonts:** Literata, Mukta and IBM Plex Mono are self-hosted woff2 files with their OFL licences in `src/app/fonts/`, loaded through `next/font/local`, so `npm run build` needs no network. Mukta is one latin + devanagari file per weight.
- **Migrations:** the container exits when migrations fail while a database URL is set, and compose restarts it (`restart: on-failure`). With no database URL, migrations are skipped and the app starts.
- **Health:** `/api/health` compares the newest migration bundled in `drizzle/meta/_journal.json` with the newest `created_at` in `drizzle.__drizzle_migrations`; a database that is behind or unreadable makes `ok` false.
- **CI:** `.github/workflows/ci.yml` migrates a pgvector service, then runs the typecheck, lint, every test and a build with Google Fonts unreachable.
- **JavaScript:** `experimental.turbopackChunking.minChunkSize` is 15 kB, which stops shared modules being copied into several chunks: the student lecture route went from 218.7 to 205.7 KB gzipped.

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

- **Classes:** home with class cards; create a class with an optional subject, rename it; switch classes or add one from the header's class switcher; the class code card with invite link, copy and show.
- **Record:** topic, tap to record and stop, timer, level meter, wake lock, "Move the phone closer" after 10 s of quiet. 30 s chunks upload in the background with retry and backoff and wait in IndexedDB until the server has them. A live transcript fills in as parts are transcribed. After 4 failures on one part, "Finish without the last part(s)".
- **Review:** the full transcript, then **Share**, **Save as draft** or **Discard** (deletes the audio).
- **Lecture list:** newest first, with draft and recording states and how many doubts each got. A draft's banner shares it; an unfinished recording's banner finishes it.
- **Overview:** "N of M listened", the stuck-by-minute chart (with a visually hidden table), most-asked moments, and the class doubts checklist, sorted not-yet-taken-up first, with **Taken up in class**.
- **Transcript tab:** every line with its ask count; deep links to a line.

### Student

- **Join** by code on a first-run screen, from the class switcher or in Settings, or by a teacher's invite link; leave from Settings.
- **Home and class:** a card per joined class; each class's lectures grouped This week / Last week / Earlier, with a Continue card, New, progress and Done.
- **Lecture screen:** notebook transcript synced to the audio (highlighted line, auto-scroll), player with play/pause, back 10 s, speed and seek. Tap a line for **Play from here** or **Ask about this**; lines show how many classmates asked.
- **Asking:** type, or tap the mic and speak (Deepgram, glossary-corrected, editable). Quick asks "Explain this simply" and "Give me an example". Answers in English, Hinglish or Hindi, citing one line, with **Hear it from class**.
- **Outcome:** **Got it** or **Still unclear**; still unclear adds the doubt to the lecture's class doubts anonymously.
- **Class doubts:** classmates' doubts with Echo's answer and a vote button; the student's own doubts are left out.
- **My doubts:** every question in the class, grouped by status, linking back to the line and the doubt.
- **Settings:** account, app language (English or Hindi), answer language (English, Hinglish, Hindi), text size (S, M, L), classes.
- **Layouts:** phone (full-screen lecture, bottom sheets), tablet (list + transcript), desktop (list + transcript + doubts panel).

## Verification

| Check | Result |
| --- | --- |
| `npm test` without a database (2026-11-28) | 578 tests in 85 files pass; 128 database-backed tests in 21 files skip |
| `npm test` with `TEST_DATABASE_URL` | The database suites cover upload and lines, retrieval, my questions, progress, audio chunks, student and teacher lecture lists, the lecture overview, the glossary store, rate limits, and the class, lecture, ownership, discard, progress, ask, outcome, vote, taken-up and preferences routes. Run them on a disposable database before shipping (below). |
| `npm run e2e:all` against a running server with real keys | Four scenarios (**manage** is described above): **core** (record two fixture parts, end, publish, save progress, ask about a line, still unclear, a second outcome refused, vote, unvote and revote, own-doubt vote refused, taken up twice, the question reads cleared, switch to Hinglish and ask again); **discard** (a draft and its audio deleted, a published lecture refused); **auth** (8 routes refuse signed-out requests, wrong roles get 403, outsiders and foreign lines get 404). Every reply is checked for leaked student ids, and everything created is deleted. |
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

- **JavaScript budget:** the student lecture route ships 205.7 KB gzipped (sum of its first-load chunks) against a 170 KB target. The fix (per-feature catalogs from the server, `zod/mini` in `callApi`) is deferred until after the demo; see [DECISIONS.md](DECISIONS.md#the-lecture-route-is-over-its-javascript-budget-knowingly).
- **Needs a phone:** seeking across chunks on Android Chrome and iPhone Safari, the mic and vibration, the Hindi UI and text sizes, IndexedDB resend after a reload, airplane mode while recording, the wake lock, and recording a real 5-minute class.
- **Background tabs:** browsers throttle timers, so a chunk recorded while the tab is hidden can run longer than 30 s, and some phones suspend recording. The teacher should keep the record screen open.
- **Untranscribed segments:** a segment whose transcription failed or had no key is transcribed again only if the same chunk is uploaded again. Its audio plays but it has no lines.
- **Thresholds need calibration** on real classes: the glossary matcher's scores (0.82, 0.88), the speech detector (level 0.08 for 150 ms), and the stuck chart's spill (0.35).
- **Gemini free tier:** rate limits apply per Google project, and free-tier content may be used by Google; a real pilot needs the paid tier.
- **Only Hindi:** the UI and answers support English and Hindi (and Hinglish). Other Indian languages are still detected by speech-to-text but get no hint, UI or answer language.
- **Lockfile on macOS:** npm sometimes drops optional wasm packages from `package-lock.json`, which breaks `npm ci` in Docker. Regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
