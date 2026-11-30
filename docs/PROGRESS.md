# Progress

Current state of the `ui-rebuild` branch (the Lecture Replay rebuild), as of 2026-11-30. Flows and the data model are in [ARCHITECTURE.md](ARCHITECTURE.md), routes in [API.md](API.md), and the reasons behind them in [DECISIONS.md](DECISIONS.md).

## Sarvam: speech-to-text fallback and a natural demo voice (2026-11-30)

- **Shipped:** Deepgram Nova-3 still transcribes lecture parts and spoken questions; Sarvam Saaras v4 (`codemix`) takes over when Deepgram fails or has no key (`src/server/adapters/sarvam.ts`, `speech-to-text.ts`). Recording parts are 25 s, under Sarvam's 30 s limit. `SARVAM_API_KEY`, `SARVAM_STT_MODEL` and `SARVAM_STT_MODE` in `.env.example` and compose. The demo lecture `scripts/visual/populate.ts` uploads is now a Hinglish "Nutrition in Plants" in four distinct parts, voiced by Sarvam Bulbul v4 (`ritu_hi_edtech`, rendered once by `scripts/visual/render-demo-lecture.ts`), in place of one macOS `say` clip about Le Chatelier repeated four times; the populated questions, practice, reply and key moments follow its content.
- **Verified:** a 29.9 s clip transcribes and a 30.3 s clip is refused by Sarvam; adapter and fallback unit tests; Deepgram `multi` and Sarvam `codemix` both transcribe a Bulbul Hinglish sample word for word.
- **Not yet:** Hindi and Hinglish audio checked by ear on a real phone; `SARVAM_API_KEY` in Vercel production (optional, for the fallback). The e2e fixture `scripts/e2e/fixtures/lecture-chunk.m4a` is still the `say` clip; nobody listens to it and its English text is what the e2e checks expect.

## Second review (2026-11-30)

A second external review found a private answer reaching classmates, practice tries outliving their question, recordings shareable with unseen gaps, seeks counted as listening, and flow problems. This wave fixes them and closes the loop after a student is stuck: teachers reply in Echo and mark where to start. Commits f3427a6 to ffb515a; the reasons are in [DECISIONS.md](DECISIONS.md#second-review-2026-11-30).

### Shipped

- **Schema:** migration `0010_second_review`: `key_moments`, `storage_deletions`, `practice_questions.revision` and `practice_attempts.revision` (unique per lecture, student and revision), `doubts.teacher_reply` and `teacher_replied_at`, `lectures.recorded_parts`, `lecture_progress.listened_ms` (backfilled from `position_ms`), `questions.abstain_reason` (existing uncited answers marked `no_match`) and `parent_question_id`.
- **Private answers stay private:** `ClassDoubt` has no `answer`; classmates see the shared wording, the cited line and the teacher's reply. The share sheet previews exactly that. The author can **Remove from class**; the teacher can **Hide from class** (`DELETE /api/doubts/[doubtId]`); either deletes the teacher's reply too, and the confirmation says so. A student's own shared doubt shows in the Class list, marked "you shared this".
- **Teacher replies:** `PUT`/`DELETE /api/doubts/[doubtId]/reply`, text up to 600 characters. Classmates see "From your teacher"; the author sees "Your teacher replied" on their question in the lecture and in My doubts, with **Hear it from class** and **Ask again**. The teacher's checklist separates **Replied in Echo** from **Discussed in class**.
- **Start here:** **Mark moment** while recording; title, rename or delete moments on the lecture page (at most 3 titled). Students get a **Start here** strip above the transcript whose chips play a clip to the next titled moment or 60 s (one rule, `keyMomentClip`, also behind the teacher's Listen), plus **Try this yourself**. Routes: `POST /api/lectures/[lectureId]/moments`, `PATCH`/`DELETE …/moments/[momentId]`.
- **Practice revisions:** editing a tried question asks **Fix the wording** (tries kept) or **New question** (students try again); tries, the answer reveal and the teacher's counts use the current revision; a stale try is 409 and the card reloads. One practice card with lifted state; the mic pauses playback, send waits for the mic, submit and reveal stop it, a late transcript is ignored; reachable in lectures without lines.
- **Recording integrity:** `POST /end {recordedParts}` seals the part count, which only grows; server coverage reports expected, received, captioned, silent (transcribed with no speech), failed and missing parts. Publishing a draft with missing or failed parts needs `acceptGaps`; the review card and the draft banner read the same coverage and both confirm. A recorder failure or the microphone ending stops the session, saves what was recorded and says why.
- **Audio deletions:** discard and losing upload attempts queue files in `storage_deletions` inside their transaction; `after()` drains the queue. `/api/health` reports `storage.oldestQueuedDeletionSeconds` without changing `ok`.
- **Listening:** listened time counts only uninterrupted playback; Done is 90% listened; the resume position is separate. Lecture rows show a played bar and class cards show listened time. Teachers see "Started replay: N of M".
- **Older tabs:** new request fields default (`recordedParts` 0, `acceptGaps` false, `listenedDeltaMs` 0, `followUpOf` null), so tabs opened before a deploy keep working.
- **Answers:** ask and publish run within the 55 s route deadline. Abstained answers give a reason: "I couldn't find this in the lecture's lines" or "Parts of this lecture have no captions yet". **Try a simpler explanation** follows up the student's own question from the same lines, shows as one thread, and isn't counted as an ask.
- **Replay:** **Hear it from class** plays the line and stops (`playRange`), with **Keep listening**; on a phone **Back to answer** reopens the sheet. Answer blocks are labelled. The phone hint sits inline above the first line.
- **Teacher lecture page:** tabs **Needs a reply** (excerpt, **Listen**, **Reply**, **Discussed in class**, **Hide**) · **Practice** · **Key moments** · **Transcript**, with **Questions by minute** (raw counts; a sentence under 3 minutes) in a disclosure.
- **Flows:** `classJoin` rate limit (10 a minute, shared by joining and the `/join?code=` page's lookups); **New code** rotates a class code; a member opening an invite sees **Open class**; `/join?code=&next=` lands on a lecture of that class after joining; invite titles don't break mid-word; sign-in opens on **Create account** for invite links and has show-password; the status banner is one line with **Details**, and on sign-in shows only when the database is down; the student lecture page is one column below `lg`; "Mine here" and "Across all lectures".

### Verification

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` after each merge | Pass after every merge; `npm run build` passes at fe79522 |
| `npx vitest run` with `TEST_DATABASE_URL` | 1,362 tests in 189 files pass at fe79522. New database suites: doubt privacy (a private marker in no other student's reply), remove and hide, teacher replies, class code rotation, the join limit, key moments, practice revisions, ask follow-ups and abstain reasons, the storage deletion queue, sealed coverage and discard through the queue, listened time |
| `npm run e2e:all` against a local production build, including the new **review** scenario (`npm run e2e:review`, `scripts/e2e/second-review.ts`) | 64 checks pass, twice at ffb515a and again after the review fixes; every row the run made is deleted (users, sessions, classes, lectures, questions, doubts, practice questions, key moments) |
| Visual checks (student at 375, 640, 1024 and 1280 in English and Hindi; teacher at 390 and 1280) | Done in English at every width (Start here, teacher reply, invite as a member, sign-in from an invite, My doubts, every teacher tab); Hindi checked by the agents that built each screen. Found and fixed: a lone tab on My doubts with one group |
| Clean clone, no `.env`, `docker compose up --build` | Pass at fe79522: migrations run, health shows the bundled `db` with a current schema and three "key not set", sign-up and teacher pages work |

### Known gaps

- **Not built this round:** password reset (needs an email service), learner switching on a shared phone, the JavaScript budget trim, voice teacher replies, board photos, languages beyond English and Hindi.
- **Request ids aren't claimed before the model call:** two concurrent submits with one id can both spend a model call; one question is stored.
- **No remove-member:** a teacher can stop further joins with a new code but can't remove a student who already joined.
- **A hide leaves no record:** the author can share the question again.
- **Lectures recorded before 0010** have no sealed count, so their missing parts are unknown; their `listened_ms` came from the old position and may count skipped stretches.
- **The deletion queue drains only on discard and upload:** with neither, files wait; health shows how long.
- **Needs a phone:** the practice mic, an interrupted recording by locking the screen, Back to answer, and Hindi at large text.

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
- **Schema:** migrations `0000`–`0010`. `0003` added transcript lines, listening progress, the doubt lifecycle, class subjects and student preferences, with a backfill for existing rows. `0004` dropped the retired features' tables and columns. `0005` and `0006` carry the review fixes and teach-back, `0007` rewrites old uncited answers, `0008` and `0009` add accounts, and `0010` carries the second review.
- **Contracts:** zod schemas for every API shape and server-rendered view, closed enums and constants (`src/contracts`).
- **Adapters:** Deepgram Nova-3 (`multi`) with language hints, glossary key terms and timed words; Gemini `gemini-3.5-flash-lite` for answers and glossaries and `gemini-embedding-2` (1536 dimensions) for embeddings. Each reports `key_not_set` without a key.
- **Storage:** S3-compatible, Vercel Blob (private) or local disk, served only through `/api/audio` with Range support.
- **Hardening:** rate limits on every route that spends provider quota (fail open), `Content-Length` checks before multipart bodies, database errors mapped to 503 and stale sessions to 401, `maxDuration` on provider routes, `Server-Timing` on transcribe and ask.
- **i18n:** every screen's copy in English and Hindi, by feature, checked by the typecheck.

### Teacher

- **Classes:** home with class cards; create a class with an optional subject, rename it; switch classes or add one from the header's class switcher; the class code card with invite link, copy, show and **New code**.
- **Record:** topic, tap to record and stop, timer, level meter, wake lock, "Move the phone closer" after 10 s of quiet. 30 s chunks upload in the background with retry and backoff and wait in IndexedDB until the server has them. A live transcript fills in as parts are transcribed. After 4 failures on one part, "Finish without the last part(s)".
- **Review:** the full transcript and the server's coverage (received out of the sealed count, missing, without captions, no speech), then **Share** (confirming any gaps), **Save as draft** or **Discard** (queues the audio for deletion). **Mark moment** while recording.
- **Lecture list:** newest first, with draft and recording states and how many doubts each got. A draft's banner shares it; an unfinished recording's banner finishes it.
- **Lecture page:** "Started replay: N of M" and four tabs: **Needs a reply** (each doubt's moment, **Listen**, **Reply**, **Discussed in class**, **Hide**), **Practice** (the question, revisions and counts), **Key moments**, and **Transcript** (every line with its ask count, **Make a key moment**, deep links to a line, and **Questions by minute** in a disclosure).

### Student

- **Join** by code on a first-run screen, from the class switcher or in Settings, or by a teacher's invite link; leave from Settings.
- **Home and class:** a card per joined class; each class's lectures grouped This week / Last week / Earlier, with a Continue card, New, progress and Done.
- **Lecture screen:** notebook transcript synced to the audio (highlighted line, auto-scroll), player with play/pause, back 10 s, speed and seek, and a **Start here** strip of the teacher's key moments. Tap a line for **Play from here** or **Ask about this**; lines show how many classmates asked.
- **Asking:** type, or tap the mic and speak (Deepgram, glossary-corrected, editable). Quick asks "Explain this simply" and "Give me an example". Answers in English, Hinglish or Hindi, citing one line, with **Hear it from class**, which plays the line and stops; or a stated reason when Echo can't find it.
- **Outcome:** **Got it** or **Still unclear**, both private; **Try a simpler explanation** follows up in the same thread; **Ask my class without my name** adds the doubt to the lecture's class doubts anonymously, and **Remove from class** takes it back.
- **Class doubts:** classmates' doubts with the shared wording, the cited line and the teacher's reply, never Echo's answer, with a vote button; the student's own is marked "you shared this".
- **My doubts:** every question in the class across all lectures, one tab per status (In class, Still unclear, Answered, Done), with **Your teacher replied** where there is a reply, linking back to the line and the doubt.
- **Settings:** account, app language (English or Hindi), answer language (English, Hinglish, Hindi), text size (S, M, L), classes.
- **Layouts:** phone and tablet below 1024 px (one column, full-screen lecture on a phone, bottom sheets), small laptop up to 1279 px (list + transcript), desktop from 1280 px (list + transcript + doubts panel, with Ask, Mine here, Class and Practice tabs).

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
- **Thresholds need calibration** on real classes: the glossary matcher's scores (0.82, 0.88), the speech detector (level 0.08 for 150 ms), and what counts as listening (a step at most 1.5× the playback speed).
- **Gemini free tier:** rate limits apply per Google project, and free-tier content may be used by Google; a real pilot needs the paid tier.
- **Only Hindi:** the UI and answers support English and Hindi (and Hinglish). Other Indian languages are still detected by speech-to-text but get no hint, UI or answer language.
- **Lockfile on macOS:** npm sometimes drops optional wasm packages from `package-lock.json`, which breaks `npm ci` in Docker. Regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
