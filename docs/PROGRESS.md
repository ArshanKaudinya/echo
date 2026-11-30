# Progress

Current state of the `ui-rebuild` branch (the Lecture Replay rebuild), as of 2026-11-29. Flows and the data model are in [ARCHITECTURE.md](ARCHITECTURE.md), routes in [API.md](API.md), and the reasons behind them in [DECISIONS.md](DECISIONS.md).

## Accounts (2026-11-29)

Real accounts replace guest sign-in, so the same classes and doubts follow a person to any device. The reasons are in [DECISIONS.md](DECISIONS.md#accounts-with-better-auth-self-hosted-in-echos-own-database).

### Shipped

- **Better Auth, self-hosted:** accounts, sessions, linked sign-in methods, verifications and sign-in rate limits live in Echo's own Postgres (migration 0008, additive). Sessions last 30 days behind the `echo.session_token` cookie. `GET`/`POST /api/auth/*` is Better Auth's handler.
- **Sign-in screen:** **Sign in** and **Create account** tabs; email and password (at least 8 characters); name and Teacher or Student when creating. A sign-up without a real role is refused, so every account has one (migration 0009). Google sign-in was removed: email and password only.
- **Sign-out** is one tap from the account menu and Settings; the session row is deleted.
- **Local versus online:** `docker compose` always uses its bundled Postgres and local disk; `.env` points dev and scripts at it (`127.0.0.1:5433`). Neon's values moved to the git-ignored `.env.neon`; the deployed app reads them from Vercel.
- **Old guest accounts** stay in the database untouched; nothing can sign into them.
- **e2e:** every scenario signs up real accounts; behind a proxy that overwrites `x-forwarded-for` (Vercel), the whole run is one client to the sign-in limits, so a limited auth request waits out `X-Retry-After` and goes again; a new **accounts** scenario (`npm run e2e:accounts`) covers sign-up, a wrong password, sign-in, sign-out, a duplicate email and choosing a role. `scripts/visual/populate.ts` signs in fixed local accounts (`ms.verma@echo.local`, `aarav@echo.local`, `priya@echo.local`).

### Verification

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run build` at e920cb9 | Pass |
| `npx vitest run` with `TEST_DATABASE_URL` | 1,152 tests in 165 files pass, including Better Auth sign-up against the database, the sign-in form and sign-out |
| Clean clone, no `.env`, `docker compose up --build` | Builds and starts; health shows the bundled `db` and three "key not set"; sign-up, sign-out and sign-in work and the account lands in the compose Postgres |
| `npm run e2e:all` against a local production build | 49 checks pass, twice in a row; nothing left behind |
| Deployed 699285f to production (2026-11-30): migrations 0005–0009 applied on Neon, then `npm run e2e:all` against echo.arshankaudinya.com | 48 checks pass; Neon row counts match those taken before the deploy |

### Known gaps

- **No password reset or email verification:** both need an email service. A forgotten password is reset by hand.
- **Self-hosted sign-in limits** trust `x-forwarded-for`, so a self-hosted server needs a proxy that overwrites it (see DECISIONS).

## Review fixes wave (2026-11-29)

An external review found that grounded answers, private learning and a recording that reaches students intact broke where components meet. This wave fixes those seams and adds teach-back. The reasons are in [DECISIONS.md](DECISIONS.md#review-fixes-2026-11-29).

### Shipped

- **Answers:** `citedLine === null` means not covered, stored as a fixed "not in this lecture" message in the answer language; only a cited answer shows a quote and **Hear it from class**. An empty transcript is answered before embedding; a failed search falls back to the lines around the asked line.
- **Private learning:** **Still unclear** only sets `unclear`. **Try a simpler explanation** asks again; **Ask my class without my name** opens a sheet with editable wording and calls `POST /api/questions/[questionId]/share`. Outcome, share and `findMyQuestion` require current membership.
- **Teacher doubts:** `doubts.context_line_id`; the checklist and **Doubts to take up in class** show each doubt's time and line. The chart is **Questions by minute**; its hidden table shows whole counts (`asksByMinute`).
- **Asking:** `requestId` per question with a unique `(student_id, request_id)` index, so a retry returns the saved question; the form is disabled while an answer loads; the loader appears after 300 ms. Stop stays visible while typing during a recording; the mic pauses playback. An answer-language chip in the ask bar.
- **Player and progress:** no audio downloads before Play; the next chunk is prefetched only while playing; progress is saved only when audio actually played.
- **Recorder:** a start abandoned mid-await releases the mic and ends its lecture as a draft. Refused chunks stay on the device; a 401 pauses uploads with a message; 2 uploads at a time per queue. The review card shows parts received, captioned and missing, gates Share, confirms sharing with gaps, offers **Retry captions**, and allows only Discard when nothing arrived.
- **Pipeline:** per-attempt audio keys, so a losing attempt deletes only its own file; audio served only for a live segment; `DELETE /api/segments/[segmentId]` and `delete-segment.ts` deleted; publish refuses an empty lecture (409); `POST /api/lectures/[lectureId]/retranscribe`; a shared 55 s provider deadline (`src/server/deadline.ts`) for upload and retranscribe; `questions.embedding` and `questions.not_covered` dropped.
- **Flows and copy:** the proxy covers `/classes/:path*` and passes the path on, so class and lecture links survive sign-in, even through a stale cookie. An invite link names its class and asks once. One `classLabel` helper. Sign-in has an English/हिंदी toggle that becomes a new student's app language. "Show to class", "Record" on the phone, and the landing page's "Your teacher checks it and shares it with the class."
- **Layout:** the doubts panel opens at `xl` (1280 px); 1024–1279 px is list + transcript with sheets. Text size applies to the answer. A dismissible first-open hint on phones floats over the transcript.
- **Teach-back:** `practice_questions` and `practice_attempts` (migration 0005). Teachers write one question per lecture on the Overview and see counts only; students get **Try a new example** at the end of the transcript or in the doubts panel, answer by text or mic, then see the teacher's answer and rate their own. Routes: `PUT`/`DELETE /api/lectures/[lectureId]/practice`, `POST /api/lectures/[lectureId]/practice/attempt`.

### Verification

| Check | Result |
| --- | --- |
| `npx vitest run` with `TEST_DATABASE_URL` at 99fcc09 | All 1,113 tests in 161 files pass against the disposable pgvector Postgres (921 at the start of the wave). New suites cover the share route, retranscribe, practice routes and store, per-attempt upload keys, the empty-lecture refusal, live-segment audio reads, provider deadlines in both adapters, session `appLanguage`, deep links through the proxy and `requireSession`, invites by code, the recorder lifecycle and upload queue, and the ask bar, player, progress saver, answer card, share sheet and practice card. |
| `npm run typecheck`, `npm run lint`, `npm run build`, `npm run e2e:all`, visual checks | Not rerun for this entry. |

### Known gaps

- **Review findings fixed before hand-off:** finishing without stalled parts now sets them aside so Share works; Retry captions no longer freezes the captioned count; deleting a practice question removes a try committed during the delete; migration 0007 rewrites old uncited answers to the fixed message. The draft banner shows coverage with Retry captions.
- **e2e:** `npm run e2e:all` passed against a local production build (42 checks, nothing left behind).
- **Identity:** guest sign-in only at the time; real accounts followed (see Accounts above).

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
- **A stale or invalid cookie lost the join code:** fixed in the review fixes wave; `requireSession()` now keeps the path the proxy passes on.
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
- **Schema:** migrations `0000`–`0006`. `0003` added transcript lines, listening progress, the doubt lifecycle, class subjects and student preferences, with a backfill for existing rows. `0004` dropped the retired features' tables and columns. `0005` and `0006` carry the review fixes and teach-back.
- **Contracts:** zod schemas for every API shape and server-rendered view, closed enums and constants (`src/contracts`).
- **Adapters:** Deepgram Nova-3 (`multi`) with language hints, glossary key terms and timed words; Gemini `gemini-3.5-flash-lite` for answers and glossaries and `gemini-embedding-2` (1536 dimensions) for embeddings. Each reports `key_not_set` without a key.
- **Storage:** S3-compatible, Vercel Blob (private) or local disk, served only through `/api/audio` with Range support.
- **Hardening:** rate limits on every route that spends provider quota (fail open), `Content-Length` checks before multipart bodies, database errors mapped to 503 and stale sessions to 401, `maxDuration` on provider routes, `Server-Timing` on transcribe and ask.
- **i18n:** every screen's copy in English and Hindi, by feature, checked by the typecheck.

### Teacher

- **Classes:** home with class cards; create a class with an optional subject, rename it; switch classes or add one from the header's class switcher; the class code card with invite link, copy and show.
- **Record:** topic, tap to record and stop, timer, level meter, wake lock, "Move the phone closer" after 10 s of quiet. 30 s chunks upload in the background with retry and backoff and wait in IndexedDB until the server has them. A live transcript fills in as parts are transcribed. After 4 failures on one part, "Finish without the last part(s)".
- **Review:** the full transcript and the parts received and captioned, then **Share**, **Save as draft** or **Discard** (deletes the audio).
- **Lecture list:** newest first, with draft and recording states and how many doubts each got. A draft's banner shares it; an unfinished recording's banner finishes it.
- **Overview:** "N of M listened", the Questions by minute chart (with a visually hidden table of whole counts), most-asked moments, the class doubts checklist with each doubt's moment, sorted not-yet-taken-up first, with **Taken up in class**, and the practice question with counts.
- **Transcript tab:** every line with its ask count; deep links to a line.

### Student

- **Join** by code on a first-run screen, from the class switcher or in Settings, or by a teacher's invite link; leave from Settings.
- **Home and class:** a card per joined class; each class's lectures grouped This week / Last week / Earlier, with a Continue card, New, progress and Done.
- **Lecture screen:** notebook transcript synced to the audio (highlighted line, auto-scroll), player with play/pause, back 10 s, speed and seek. Tap a line for **Play from here** or **Ask about this**; lines show how many classmates asked.
- **Asking:** type, or tap the mic and speak (Deepgram, glossary-corrected, editable). Quick asks "Explain this simply" and "Give me an example". Answers in English, Hinglish or Hindi, citing one line, with **Hear it from class**.
- **Outcome:** **Got it** or **Still unclear**, both private; **Ask my class without my name** adds the doubt to the lecture's class doubts anonymously.
- **Class doubts:** classmates' doubts with Echo's answer and a vote button; the student's own doubts are left out.
- **My doubts:** every question in the class, one tab per status (In class, Still unclear, Answered, Done), linking back to the line and the doubt.
- **Settings:** account, app language (English or Hindi), answer language (English, Hinglish, Hindi), text size (S, M, L), classes.
- **Layouts:** phone (full-screen lecture, bottom sheets), tablet and small laptop up to 1279 px (list + transcript), desktop from 1280 px (list + transcript + doubts panel, with Ask, Yours, Class and Practice tabs).

## Verification

| Check | Result |
| --- | --- |
| `npm test` without a database (2026-11-28) | 578 tests in 85 files pass; 128 database-backed tests in 21 files skip |
| `npm test` with `TEST_DATABASE_URL` | The database suites cover upload and lines, retrieval, my questions, progress, audio chunks, student and teacher lecture lists, the lecture overview, the glossary store, rate limits, and the class, lecture, ownership, discard, progress, ask, outcome, vote, taken-up and preferences routes. Run them on a disposable database before shipping (below). |
| `npm run e2e:all` against a running server with real keys | Five scenarios (**accounts** and **manage** are described above): **core** (record two fixture parts, end, publish, save progress, ask about a line, still unclear, a second outcome refused, vote, unvote and revote, own-doubt vote refused, taken up twice, the question reads cleared, switch to Hinglish and ask again); **discard** (a draft and its audio deleted, a published lecture refused); **auth** (8 routes refuse signed-out requests, wrong roles get 403, outsiders and foreign lines get 404). Every reply is checked for leaked student ids, and everything created is deleted. |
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
- **Untranscribed segments:** a segment whose transcription failed or had no key is transcribed again when the same chunk is uploaded again, or by **Retry captions** before sharing. Otherwise its audio plays but it has no lines.
- **Thresholds need calibration** on real classes: the glossary matcher's scores (0.82, 0.88), the speech detector (level 0.08 for 150 ms), and the stuck chart's spill (0.35).
- **Gemini free tier:** rate limits apply per Google project, and free-tier content may be used by Google; a real pilot needs the paid tier.
- **Only Hindi:** the UI and answers support English and Hindi (and Hinglish). Other Indian languages are still detected by speech-to-text but get no hint, UI or answer language.
- **Lockfile on macOS:** npm sometimes drops optional wasm packages from `package-lock.json`, which breaks `npm ci` in Docker. Regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
