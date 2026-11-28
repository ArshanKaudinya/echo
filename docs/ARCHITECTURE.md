# Architecture

Echo is one Next.js 16 App Router app. Pages and route handlers live in `src/app`; server logic lives in `src/server`; every API shape and closed value set is a zod schema in `src/contracts`. Pages are Server Components that read through `src/server/*` at request time; the browser changes data only through the API routes in [API.md](API.md). It ships as one container (standalone output) or deploys to Vercel.

```mermaid
flowchart LR
  T["Teacher browser<br/>/teach/…/record"] -->|30 s audio chunks| API
  S["Student browser<br/>/classes/…"] -->|questions, outcomes, votes, progress| API
  S -->|whole chunk files| AU["/api/audio"]
  P["Server Components<br/>pages and layouts"] --> SRV
  API["Route handlers<br/>src/app/api"] --> SRV["src/server/*"]
  AU --> ST
  SRV --> DB[("Postgres + pgvector")]
  SRV --> ST[("Audio storage<br/>S3 / Vercel Blob / disk")]
  SRV --> DG["Deepgram Nova-3<br/>speech-to-text"]
  SRV --> GM["Gemini<br/>answers, glossary, embeddings"]
```

Module paths below are under `src/server/` unless they start with `src/`. Record-screen files are under `src/app/teach/[classId]/record/`; student lecture-screen files are under `src/app/(student)/classes/[classId]/lectures/[lectureId]/`.

## Routes and navigation

| Role | Path | Screen |
| --- | --- | --- |
| Anyone | `/` | Sign-in, with "How it works". A signed-in user is redirected home. |
| Student | `/classes` | Home: a card per joined class. No classes redirects to `/join`. |
| Student | `/classes/[classId]` | The class's shared lectures |
| Student | `/classes/[classId]/lectures/[lectureId]` | The lecture screen |
| Student | `/classes/[classId]/doubts` | My doubts in that class |
| Student | `/settings`, `/join` | Account-wide: preferences, classes, leave and join |
| Teacher | `/teach` | Home: a card per class (`teacher/teacher-class-cards.ts` `listTeacherClassCards`: code and counts of students, lectures and open doubts; no student column is selected). No classes redirects to `/teach/new`. |
| Teacher | `/teach/new` | Create a class |
| Teacher | `/teach/[classId]` | The class page: lecture list, rename, the code with invite link, copy and show |
| Teacher | `/teach/[classId]/lectures/[lectureId]`, `/teach/[classId]/record` | Lecture overview and transcript; recording |

- **The class is in the URL.** Every class-scoped student page reads `[classId]` from its path and checks it against the student's joined classes (`student/student-classes.ts` `listJoinedClasses`, cached per request). A malformed or unknown id is 404. A real class the student hasn't joined shows a preview (name, subject, teacher, never the code) with **Join a class** (`findClassPreview`). A lecture page also checks that the lecture belongs to the class in the path.
- **Home by role.** `/` redirects a signed-in student to `/classes` (or `/join` with no classes) and a teacher to `/teach` (or `/teach/new`). A teacher who opens a student path, or a student a teacher path, is sent to `/`.
- **One header.** `src/components/app-header.tsx` `AppHeader` renders for both roles at every width: "Echo" at the top left linking home, a class switcher inside a class, the section tabs from `sm` up, and `account-menu.tsx` at the right (name, role, Settings for students, Sign out with the existing confirmation). The menu is the `ui/menu.tsx` `MenuButton` building block.
- **Class switcher keeps the section.** Students: `(student)/class-switcher.tsx` maps the current segments through `class-switch-href.ts`, so My doubts stays on My doubts and anything else opens the other class's lectures. Teachers: `teach/[classId]/class-picker.tsx` uses `class-section-href.ts` `classSectionHref`, so Record stays on Record and a lecture page opens the other class's page (a lecture belongs to one class). The last option is **Join a class** or **+ New class**.
- **Phones.** Inside a student's class, a bottom nav with the same two tabs (Lectures, My doubts) replaces the header tabs below `sm`. Teachers have no tabs: Record a lecture is a header button on every class screen except the recorder. An open student lecture is full-screen on a phone: `student-chrome.tsx` hides the header and bottom nav, and the lecture's back button goes to the previous Echo page or, when the lecture was opened directly, replaces it with its class (`in-app-history.tsx`). The record screen hides the teacher header while recording.
- **Titles and identity.** The root layout's title template is `%s · Echo`; each page sets its own title through `metadata` or `generateMetadata`. `src/app/manifest.ts`, `icon.svg`, `apple-icon.png` and `public/icons/` give Echo its installable icon. `<html lang>` follows the viewer's app language (`viewer-language-or-english.ts`), English when signed out or a teacher.
- **Status banner.** Shown on sign-in and every teacher screen, not to students: it names missing keys and configuration for whoever runs Echo.
- **Loading, errors, not found** (landing in parallel): route `loading.tsx` skeletons, and `error.tsx` and `not-found.tsx` that keep the header.

## Request flows

### Record and upload

1. **Start.** On the record screen (`use-recording-session.ts`) the teacher types a topic and taps record. The browser opens the mic, then `POST /api/classes/[classId]/lectures` creates the lecture with status `recording`.
2. **Chunk.** `chunked-recorder.ts` stops and restarts `MediaRecorder` every `RECORDING_CHUNK_MS` (30 s), so each chunk is a complete, playable file at 64 kbps.
3. **Queue.** `upload-queue.ts` saves each chunk to IndexedDB (`pending-chunks.ts`), then uploads it (`send-chunk.ts`, 75 s timeout). No status, 5xx, 408 and 429 retry with backoff from 1 s doubling to 30 s (`src/app/_shared/retry.ts`), waking on the browser's `online` event. A chunk leaves IndexedDB once the server has it or refuses it.
4. **Upload.** `POST /api/lectures/[lectureId]/segments` checks role, `Content-Length` and file type, then ownership and that the lecture is still recording, then the `segmentUpload` rate limit, then `lectures/upload-segment.ts`:
   1. If a segment already exists at this position, return it, transcribing it now if it never was (a retry carries the same bytes).
   2. Store the audio at `lectures/<lectureId>/<position>.<ext>` (`lectures/segment-audio.ts`, `storage/`).
   3. Transcribe with Deepgram, sending the class glossary as key terms (`glossary/match-glossary.ts` `selectKeyTerms`: at most 50 terms and 1,000 characters).
   4. Embed the segment text (purpose `document`). A failure leaves the vector null; publish fills it.
   5. Split Deepgram's punctuated, timed words into lines (`lectures/split-into-lines.ts`): a line ends at a sentence end (`.`, `?`, `!`, `।`), before it would pass 12 s, or at 28 words. Word times are clamped to the segment and made monotonic. A transcript without word timings becomes one line spanning the segment.
   6. Insert the segment and its lines in one transaction that locks the lecture row (`lectures/lectures.ts` `insertSegment`, `lectures/transcript-lines.ts`). A published lecture accepts no new segment, and the stored audio is deleted.
5. **Live transcript.** The upload response carries the new lines, which the record screen shows as they arrive.
6. **Stop.** Tapping stop waits for the queue to settle, then `POST /api/lectures/[lectureId]/end` moves the lecture to `draft` and the review card opens. After 4 failed attempts on one chunk, "Finish without the last part(s)" ends the lecture while the queue keeps retrying.
7. **Review.** **Share** publishes (next flow). **Save as draft** leaves it a draft; the teacher can share it later from the lecture's banner. **Discard** deletes it (see [Discard](#discard)).
8. **Resend.** When the record screen opens and IndexedDB holds chunks for the class, it resends them (`use-resends.ts`) and reports the result.

### Publish

1. `POST /api/lectures/[lectureId]/publish` checks ownership and the `teacherModelCall` rate limit, then `lectures/publish-lecture.ts`.
2. A `recording` lecture is refused (409). Otherwise it embeds the segments that have text and no embedding (one request per text, four at a time).
3. In one transaction it locks the lecture row, writes the embeddings and moves the lecture from `draft` to `published`. Publishing a published lecture fills any remaining gaps and changes nothing else.
4. If embedding fails, the lecture stays a draft: 503 `key_not_set` or 502 `provider_error`.
5. After the response, `after()` runs `glossary/build-lecture-glossary.ts`: one Gemini call over the transcript (`glossary/extract-glossary.ts`, at most 30 terms). `glossary/glossary-store.ts` stores each term once per class, case-insensitively, and sets `lectures.glossary_built_at`. Failures are logged and never undo the publish. The glossary has no UI; it only improves speech-to-text.

### Transcribe a spoken doubt

1. The student taps the mic in the ask bar (`use-voice-question.ts` on `src/app/_shared/use-hold-to-talk.ts`) and taps again to stop. Recordings with no detected speech are not uploaded.
2. `POST /api/classes/[classId]/questions/transcribe` checks membership and the upload size, then the `transcription` rate limit.
3. It reads the student's answer language and the class glossary. Deepgram gets `language_hint=en`, plus `hi` when the answer language is Hindi or Hinglish (`users/speech-language-hints.ts`), and the glossary as `keyterm`s. On a 400 with hints or key terms, the adapter retries once without them.
4. `glossary/match-glossary.ts` `correctTranscript` replaces runs of heard words that sound like a glossary term with the term's spelling. A run that sounds equally like two terms is left as heard.
5. The corrected text lands in the ask field, still editable.

### Ask about a line

`POST /api/lectures/[lectureId]/questions` → `questions/ask-about-lecture.ts`, with live dependencies wired and timed in the route.

1. **Context.** If the student tapped a line ("Ask about this"), `questions/lecture-retrieval.ts` `findLinesAround` loads it and up to 3 lines either side. A line from another lecture is 404.
2. **Embed** the question (purpose `query`).
3. **Retrieve.** `findNearestLectureLines` ranks this lecture's embedded segments exactly and takes the lines of the nearest `RETRIEVAL_TOP_K` (3).
4. **Prompt.** The retrieved and context lines, deduplicated and in time order, are labelled `L1`, `L2`… (`questions/line-prompt.ts`). The user message is one JSON object: lecture title, labelled lines, the label being asked about, and the question. The instructions ask for 2-3 sentences in the student's answer language (simple English, Hinglish or Hindi in Devanagari), using only the teacher's lines.
5. **Answer.** The reply's JSON schema is `{answer, line}`, where `line` is one of the given labels or null. `questions/line-answer-parsing.ts` maps the label back to its line.
6. **Save.** `questions/my-questions.ts` stores the question with status `answered`, its context and cited line ids, and returns it as a `MyQuestion`.
7. A lecture with no lines gets a fixed "couldn't find this in the lecture" answer in the student's language, without a model call.
8. In the browser, `use-ask-flow.ts` keeps the loader up for at least `MIN_ANSWER_LOADER_MS` (1 s), then shows the doubt card. **Hear it from class** seeks to `HEAR_LEAD_IN_MS` (2 s) before the cited line and plays.

### Outcome and class doubt

1. The student taps **Got it** or **Still unclear**: `PATCH /api/questions/[questionId]` → `questions/question-outcome.ts`.
2. In one transaction it moves the student's own `answered` question to `resolved` or `unclear`. The status guard lets exactly one of two concurrent requests through; anything already rated is 409.
3. `still_unclear` inserts a `doubts` row in the same transaction, copying the class, lecture, cited line and question text, with the student as `author_id`.

### Votes and taken up in class

1. Classmates see the lecture's class doubts (`doubts/class-doubts.ts` `listClassDoubts`, most votes first, at most 100) with the answer and cited line. The student's own doubts are filtered out of Class doubts on the lecture screen; they stay under the student's own doubts.
2. `PUT`/`DELETE /api/doubts/[doubtId]/vote` → `setVote`: members of the class other than the author, idempotent both ways.
3. The teacher's checklist (`teacher/teacher-class-doubts.ts`) lists doubts not yet taken up first, then by votes. `PUT`/`DELETE /api/doubts/[doubtId]/cleared` → `setCleared` sets or clears `doubts.cleared_at`, only on the teacher's own classes; a second PUT keeps the first time.
4. A student's question whose doubt has `cleared_at` reads `cleared` ("Taken up in class") in `MyQuestion.status`.

### Where students got stuck

`teacher/lecture-overview.ts` `getLectureOverview` builds the teacher's Overview tab in parallel queries; only the member count (`classes/classes.ts` `countClassMembers`) waits for the lecture's row:

1. **Asks per line** (`lectures/line-ask-counts.ts`): every question on the lecture counts once, at its context line, or its cited line when it has none. Students and teachers see the same numbers.
2. **Stuck by minute** (`teacher/stuck-by-minute.ts`): one bin per started minute of the lecture. Each line adds its asks to its own minute and `STUCK_SPILL` (0.35) of them to each neighbouring minute.
3. **Most-asked moments:** up to `STUCK_TOP_MOMENTS` (3) lines with asks, most asked first, shown as "Asked N times".
4. **Listened:** members with saved progress past 0, out of the class's members.
5. **Class doubts:** the checklist above.

### Progress

1. Opening a lecture inserts a `lecture_progress` row at 0 if there is none (`student/progress.ts` `markOpened`). A row means opened, which clears "New".
2. While playing, `use-progress-saver.ts` posts the position every `PROGRESS_SAVE_MS` (10 s), and sends it by `navigator.sendBeacon` on pause, when the page is hidden, and on `pagehide`.
3. `POST /api/lectures/[lectureId]/progress` upserts the position. The lecture list shows **Continue**, **New**, a progress bar, or **Done** once `DONE_FRACTION` (90%) is played.

### Preferences

`PATCH /api/me/preferences` → `users/preferences.ts` writes any of `app_language` (`en`/`hi`), `answer_language` (`en`/`hinglish`/`hi`) and `text_size` (`S`/`M`/`L`) on the student's `users` row. Pages read them at request time: the layout picks the UI language, the lecture page renders the transcript at the chosen size with no layout shift, and the ask and transcribe routes read the answer language.

### Discard

`DELETE /api/lectures/[lectureId]` → `lectures/discard-lecture.ts`. In one transaction it locks the lecture row (the same lock publish and upload take), refuses a published lecture (409), deletes every segment's audio from storage, then deletes the lecture; segments and lines go by cascade. If storage fails, the lecture stays and can be discarded again. The record screen also forgets the lecture's chunks in IndexedDB.

### Join link

1. On the class page, **Share invite link** opens the system share sheet with `<origin>/join?code=<code>`, or copies the link where there is none (`share-invite-button.tsx`, `join-link.ts`). **Show code** opens a large view of the code and link for a projector.
2. `src/proxy.ts` matches only `/join`. A request without the `echo_session` cookie is redirected to `/?next=/join?code=…`. The proxy only checks that the cookie exists; the page verifies it.
3. Sign-in reads `next` through `src/app/safe-next-path.ts`, which allows only `/join`, optionally with one valid `code`, so `next` can never leave Echo. After signing in, a student goes to `next`; a teacher ignores it. A student who is already signed in and opens `/?next=…` is redirected there too.
4. `/join` prefills the code; the Join button takes focus but the student still taps it. `POST /api/classes/join` returns the class and `alreadyMember`; the form toasts "Joined …" or "You're already in …" and replaces the page with `/classes/[classId]`.
5. A cookie that exists but no longer verifies (expired, or signed by an old secret) passes the proxy, and `requireSession()` then redirects to `/` without `next`, so the code is lost.

### Rename, unshare and leave

- `PATCH /api/classes/[classId]` → `classes/classes.ts` `updateClass`: one update guarded by the class's teacher; anyone else gets 404.
- `PATCH /api/lectures/[lectureId]` → `lectures/rename-lecture.ts`: renames the teacher's lecture in any status.
- `POST /api/lectures/[lectureId]/unpublish` → `lectures/unpublish-lecture.ts`: under the lecture row lock, moves `published` back to `draft`, clears `published_at` and `glossary_built_at`, and deletes the lecture's glossary terms so another lecture can own them. Questions, doubts and progress stay; publishing again embeds only what is missing and rebuilds the glossary. While unshared, every student page and route about the lecture is 404, and its open doubts drop out of the teacher's class-card count. Publishing again sets a new `published_at`, so the lecture sorts and groups as new (This week). The teacher's ⋯ menu on a shared lecture offers **Unshare** behind a confirmation; on a draft it offers **Discard**.
- `DELETE /api/classes/[classId]/membership` → `classes/classes.ts` `leaveClass`: deletes only the membership row; the student's questions, doubts and progress stay, and the class's lectures answer 404 to them because access needs membership. Students leave from Settings, behind a confirmation; the class then shows the not-joined preview, and joining again with the code restores everything.

## Data model

Schema: `src/db/schema.ts`. Migrations: `drizzle/0000`–`0004`. `0003_lecture_replay.sql` added transcript lines, progress, the doubt lifecycle, class subjects and preferences, and backfilled one line per existing transcribed segment. `0004_retire_old_features.sql` backfilled `questions.cited_line_id`, then dropped FAQs, question-segment links, follow-ups, teacher answers and home language. Every id is a random UUID.

| Table | Columns | References (on delete) |
| --- | --- | --- |
| `users` | `name`, `role` (`teacher`/`student`), `app_language` (default `en`), `answer_language` (default `en`), `text_size` (default `M`) | |
| `classes` | `name`, `subject` (nullable), `code` (6 chars, `^[A-Z0-9]{6}$`, unique) | `teacher_id` → users (cascade) |
| `memberships` | PK `(class_id, user_id)`, `joined_at` | class (cascade), user (cascade) |
| `lectures` | `topic`, `status` (`recording`/`draft`/`published`), `started_at`, `ended_at`, `published_at`, `glossary_built_at` | class (cascade) |
| `segments` | `position` (unique per lecture), `start_ms`, `end_ms`, `text`, `transcription` (`transcribed`/`key_not_set`/`failed`), `audio_path`, `embedding vector(1536)` | lecture (cascade) |
| `transcript_lines` | `start_ms`, `end_ms` (from the start of the lecture), `text`; index `(lecture_id, start_ms)` | lecture (cascade), segment (cascade) |
| `lecture_progress` | PK `(user_id, lecture_id)`, `position_ms`, `updated_at` | user (cascade), lecture (cascade) |
| `questions` | `heard_text`, `final_text`, `answer`, `status` (`answered`/`resolved`/`unclear`), `not_covered`, `embedding vector(1536)` | class (cascade), `student_id` → users (cascade), `lecture_id` (nullable, for rows older than 0003; cascade), `context_line_id` and `cited_line_id` → lines (set null) |
| `doubts` | `text` (copied from the question), `cleared_at`, unique `question_id` | class (cascade), lecture (cascade), `question_id` → questions (set null), `cited_line_id` → lines (set null), `author_id` → users (cascade) |
| `doubt_votes` | PK `(doubt_id, user_id)` | doubt (cascade), user (cascade) |
| `glossary_terms` | `term`, unique `(class_id, lower(term))` | class (cascade), lecture (cascade) |
| `rate_limits` | PK `(key, window_start)`, `count` | |

- A lecture's duration is the end of its last segment (`lectures/lecture-duration.ts`); there is no duration column.
- `segments.embedding` has an HNSW cosine index, which retrieval deliberately bypasses (see [DECISIONS.md](DECISIONS.md#exact-retrieval-in-a-materialized-cte)).
- Deleting a user deletes their classes, lectures, questions, doubts and votes by cascade. Lecture audio files are deleted only by discard and `DELETE /api/segments/[segmentId]`.

## Player

The student lecture screen plays a lecture made of many 30 s files as one timeline (`use-lecture-player.ts`).

- **One `<audio>` element.** `timeline.ts` `locate` binary-searches the chunks (`AudioChunk[]` from the server) to turn a lecture position into a chunk and an offset. When a chunk ends, the next one loads and keeps playing.
- **Blob chunks.** MediaRecorder WebM has no cues, so seeking inside a file is only reliable once the whole file is loaded. Each chunk is fetched whole and played from an object URL. A seek into a chunk that isn't loaded waits for its download; a generation counter drops downloads that a newer seek has overtaken.
- **Prefetch.** Loading a chunk starts downloading the next one. At most 3 object URLs are kept, never evicting the current and next chunk.
- **Position store.** The position changes several times a second, so it is a small external store (`PositionStore` in `player-types.ts`), not React state. Components that show the time read it with `useSyncExternalStore`.
- **Active line on the DOM.** `use-active-line.ts` subscribes to the store, finds the current line by binary search (`active-line.ts`), and sets `data-active` and `aria-current` on that row directly, scrolling it to about 30% from the top. Playback never re-renders the transcript.
- **Controls:** play/pause (Space, ignored in text fields), back 10 s, speed 1× → 1.5× → 2×, and a range input for seeking.
- **Buffering and audio errors:** visible states for both are landing in parallel.

## Anonymity

Teachers see counts, never people. Students see classmates' doubts, never who asked.

- `doubts.author_id` exists only to enforce rules (no voting on your own doubt). Queries never select it; they compare it with the viewer and return `postedByMe`.
- No teacher-facing contract (`src/contracts/teacher.ts`) has a student field. Teachers get "Asked N times" per line, vote counts, and "listened N of M".
- Student contracts carry `postedByMe` and `votedByMe` only. The `ClassDoubt` schema strips any author field (`contracts.test.ts`).
- Every e2e run checks that no reply except sign-in contains a student id (`scripts/e2e/harness.ts` `assertNoStudentIdLeaks`).

## i18n

- Copy lives in `src/i18n/messages/<feature>.ts`, each exporting `{ en, hi }` typed so Hindi has every English key with the same shape (`src/i18n/catalog.ts`). `src/i18n/messages.ts` combines the features.
- Server components call `getMessages(await viewerLanguage(user))`; client components call `useMessages()` under `<I18nProvider>`.
- Students choose the app language in Settings; teachers always get English. The root layout sets `<html lang>` to `en-IN` or `hi` from the viewer, and the student layout repeats it on its root.
- Dates are formatted in Asia/Kolkata (`src/app/_shared/format.ts`); Hindi date formatting is landing in parallel.
- The answer language is separate from the app language: a student can read the UI in English and get Hinglish answers.
- Fonts come through `next/font`: Literata for headings, Mukta (Latin and Devanagari) for body text, IBM Plex Mono for times.

## Adapters

Providers sit behind the interfaces in `src/contracts/adapters.ts` and are returned by `src/server/adapters/index.ts`.

| Interface | Implementation | Notes |
| --- | --- | --- |
| `SpeechToText` | `adapters/deepgram.ts` | Pre-recorded `POST /v1/listen` with `model` (`nova-3`), `language` (`multi`), `smart_format`, optional `language_hint` and `keyterm`. Returns text and punctuated timed words. 40 s timeout. One retry without hints and key terms on a 400. |
| `LanguageModel` | `adapters/gemini.ts` | JSON schema output when requested, `maxOutputTokens` from the caller, thinking level from `GEMINI_THINKING_LEVEL`. 30 s timeout. |
| `Embeddings` | `adapters/gemini.ts` | One request per text, 4 at a time, 1536 dimensions, with the query or document prefix for the purpose. |

Gemini calls retry a 429 or 503 twice, after about 0.4 s and 1.2 s plus jitter. Each adapter reads its key at call time and returns `{ ok: false, reason: "key_not_set", missing }` without one, so routes answer 503 `key_not_set` and screens show a "key not set" message. Provider failures become 502s.

## Storage

`storage/index.ts` picks the backend on every call:

1. **S3-compatible** when all five `S3_*` variables are set.
2. **Vercel Blob** (private) when `BLOB_READ_WRITE_TOKEN` is set, or `VERCEL_OIDC_TOKEN` and `BLOB_STORE_ID` are.
3. **Local disk** under `AUDIO_STORAGE_DIR` (default `./data/audio`).

A partial S3 configuration, or local disk on Vercel, shows a warning in `/api/health` and the status banner. Audio is served only through `GET /api/audio/[...key]`, which maps the key back to its lecture and applies the lecture's visibility. It honours single byte ranges with 206 and answers 416 past the end.

On the device, recorded chunks wait in IndexedDB (database `echo`, store `pending-chunks`, key `[lectureId, position]`, index `classId`) until uploaded. The recorder asks for `navigator.storage.persist()` and holds a screen wake lock while recording. There is no service worker.

## Sessions and authorization

- Sign-in (`POST /api/session`) inserts a new `users` row and sets the `echo_session` cookie. There is no password.
- The cookie is an HMAC-SHA256-signed `{userId, name, role, iat}` (`auth/session-token.ts`), valid for 30 days, `httpOnly`, `sameSite=lax`, and `secure` over HTTPS.
- The secret is `SESSION_SECRET`, or a random per-process secret when unset. Under Docker, `docker-entrypoint.sh` generates one onto the `secrets` volume.
- Pages call `requireSession()`, which redirects to `/`; routes call `getSession()` and answer 401. `/` redirects by role (see [Routes and navigation](#routes-and-navigation)).
- **Session expiry.** When any route but sign-in answers 401 `unauthenticated`, `callApi` sends the browser to `/?expired=1` with a full page load, which drops pages cached for the old session. Sign-in then shows that the user was signed out and must rejoin their classes by code.
- Class-scoped queries join through `classes.teacher_id` (teacher) or `memberships` (student). `classes/access.ts` `findAccessibleClass`, `lectures/lectures.ts` `findLecture` and `student/student-lectures.ts` `findStudentLecture` are the gates. Anything the user may not see is 404, the same as something that doesn't exist.

## Rate limits

`http/rate-limit.ts` `enforceRateLimit(name, subject)` counts requests in fixed windows in `rate_limits` and answers 429 once a count passes its limit. About 1 call in 100 also deletes windows older than a day. Any database error lets the request through.

| Name | Limit | Subject | Route |
| --- | --- | --- | --- |
| `question` | 30 per minute | student | `POST /api/lectures/[lectureId]/questions` |
| `transcription` | 30 per minute | student | `POST /api/classes/[classId]/questions/transcribe` |
| `segmentUpload` | 20 per minute | teacher and lecture | `POST /api/lectures/[lectureId]/segments` |
| `teacherModelCall` | 10 per hour | teacher | `POST /api/lectures/[lectureId]/publish` |

## Error mapping

All errors are `ApiError` (`src/contracts/common.ts`), built by `http/api-error.ts`. Routes return expected outcomes explicitly; anything else goes to `http/route-failure.ts` `failureResponse`, which walks the error's `cause` chain:

| Cause | Response |
| --- | --- |
| `DATABASE_URL` not set, a network error (`ECONNREFUSED`, `ETIMEDOUT`, …), SQLSTATE class `08`, `57P01`–`57P03` or `53300` | 503 `database_unavailable` |
| Foreign-key violation (`23503`) on a users constraint: the signed-in user no longer exists | 401 `unauthenticated`, cookie cleared |
| Anything else | 500 `internal`, logged |

Routes that call providers set `maxDuration = 60` (segments, transcribe, questions, publish). The 40 s Deepgram timeout keeps a slow transcription inside it, so the chunk is saved as `failed` rather than lost.
