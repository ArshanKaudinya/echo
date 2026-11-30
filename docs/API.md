# API

Every route lives under `src/app/api/**/route.ts`. Request and response shapes are zod schemas in `src/contracts/`; this page names them and does not repeat their fields. Bodies are JSON unless marked multipart.

Screens don't fetch their first view through these routes: pages read through `src/server/*` on the server and pass contract-typed props (`StudentLectureView`, `LectureOverview`, …). The browser calls the API only to change something, through `callApi` (`src/app/call-api.ts`).

## Conventions

- **Errors** are `ApiError` (`src/contracts/common.ts`): `{ "error": { "code", "message" } }`. `message` is written for the user and safe to show.
- **Auth.** Better Auth, self-hosted under `/api/auth/*`, sets the `echo.session_token` cookie (`__Secure-` prefixed over HTTPS); sessions are rows in `auth_sessions`. A missing, expired or signed-out session, or an account that hasn't chosen a role yet, is 401 `unauthenticated` on Echo's routes. In the browser, `callApi` answers a 401 `unauthenticated` by loading `/?expired=1`, unless the caller passes `onSessionExpiry: "report"`; the recorder's chunk uploads do, so a 401 pauses them instead of leaving the page. Calls to `/api/auth/*` go through `src/app/auth-api.ts` instead, because Better Auth replies in its own error shape.
- **Role.** A route for the other role is 403 `forbidden`. The exceptions are `DELETE /api/lectures/[lectureId]` and `PATCH /api/classes/[classId]`, which answer 404 to a student, and `DELETE /api/doubts/[doubtId]`, which both roles call.
- **Ownership.** "Teacher" below means the teacher of the class; "member" means a student who has joined it. An id that is malformed, unknown, or not visible to the caller is 404 `not_found`; the API never says which.
- **Students and lectures.** Students see only `published` lectures, and only in classes they joined. While a lecture is unshared, every student route about it, its doubts or questions on it is 404; sharing it again restores them.
- **Unexpected failures** (every Echo route except `GET /api/health`): 503 `database_unavailable` when the database is unreachable, else 500 `internal`. See [ARCHITECTURE.md](ARCHITECTURE.md#error-mapping).
- **Provider keys.** A missing key is 503 `key_not_set` with a message naming the variable; a provider failure is 502 `provider_error`.
- **New fields default.** Request fields added on 2026-11-30 may be left out, so a tab opened before a deploy keeps working: `recordedParts` defaults to 0, `acceptGaps` to false, `listenedDeltaMs` to 0 and `followUpOf` to null.
- **Conflicts** are 409 `conflict`, with a message that says what to do. There are no finer codes: a stale practice revision and a recording with unconfirmed gaps are both plain `conflict`.
- **Rate limits** return 429 `rate_limited`. Limits are in [ARCHITECTURE.md](ARCHITECTURE.md#rate-limits).
- **Multipart uploads** must send `Content-Length`; a missing one, or one over the limit, is 413 before the body is read. The audio file may be at most 4,000,000 bytes (`MAX_AUDIO_UPLOAD_BYTES`), below Vercel's request body limit. Accepted types: `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg`, `audio/wav`.

## Session, preferences and health

Contracts: `src/contracts/session.ts`, `src/contracts/health.ts`.

| Method | Path | Caller | Request → response | Errors |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/sign-up/email` | Anyone | Better Auth: `{name, email, password, role, appLanguage}` → `200`, creates the account and signs in. Passwords need 8+ characters. `role` must be `teacher` or `student`; only a student keeps `appLanguage`. | 400 short password, bad email, or a missing or made-up role; 422 email taken; 429 |
| POST | `/api/auth/sign-in/email` | Anyone | Better Auth: `{email, password}` → `200`, sets the cookie | 401 wrong email or password; 429 |
| POST | `/api/auth/sign-out` | Signed in | Better Auth → `200`, deletes the session row and clears the cookie | |
| GET | `/api/auth/get-session` | Anyone | Better Auth → the session and user, or `null` | |
| PATCH | `/api/me/preferences` | Student | `UpdatePreferencesRequest` (any non-empty subset of `appLanguage`, `answerLanguage`, `textSize`) → `200 PreferencesResponse` | 400; 403; 404 when the user no longer exists |
| GET | `/api/health` | Anyone | → `200 HealthResponse`, always 200, `Cache-Control: no-store`. `storage.oldestQueuedDeletionSeconds` is the age of the oldest audio file waiting in the deletion queue, or null when the queue is empty or can't be read; it never changes `ok`. | |

## Classes

Contracts: `src/contracts/classes.ts`.

| Method | Path | Caller | Request → response | Errors |
| --- | --- | --- | --- | --- |
| GET | `/api/classes` | Signed in | → `200 ListClassesResponse`: classes the teacher teaches, or the student has joined | |
| POST | `/api/classes` | Teacher | `CreateClassRequest` (`name`, optional `subject`) → `201 CreateClassResponse` with a new 6-character code | 400; 403 |
| POST | `/api/classes/join` | Student. Rate limit `classJoin`, which counts right and wrong codes alike, and also the `/join?code=` page's lookups. | `JoinClassRequest` (code is trimmed and upper-cased) → `200 JoinClassResponse`. Joining twice is a no-op that reports `alreadyMember: true`. | 400; 403; 404 "No class has that code."; 429 after 10 tries in a minute |
| PATCH | `/api/classes/[classId]` | Teacher | `UpdateClassRequest` (`name`, `subject` or null to clear it; both trimmed) → `200 UpdateClassResponse`. The code doesn't change. | 400; 404 (also for students) |
| POST | `/api/classes/[classId]/code` | Teacher | No body → `200 UpdateClassResponse` with a new code. The old code stops working at once; members stay. | 403; 404 |
| DELETE | `/api/classes/[classId]/membership` | Member | → `204`. Deletes only the membership; the student's questions, doubts, votes and progress stay. | 403; 404 when not a member |

## Recording and publishing

Contracts: `src/contracts/lectures.ts`, `src/contracts/segments.ts`, `src/contracts/lines.ts`, `RetranscribeResponse` in `src/contracts/teacher.ts`.

| Method | Path | Caller | Request → response | Errors |
| --- | --- | --- | --- | --- |
| POST | `/api/classes/[classId]/lectures` | Teacher | `StartLectureRequest` → `201 LectureResponse`, status `recording` | 400; 403; 404 |
| POST | `/api/lectures/[lectureId]/segments` | Teacher. Rate limit `segmentUpload`. | Multipart: `audio` file plus `UploadSegmentFields` (`position`, `startMs`, `endMs`) → `200 UploadSegmentResponse`: the segment, its transcription outcome and its transcript lines. Uploading a position again returns the saved segment, transcribing it if it never was. Each attempt stores its audio under its own key; an attempt that fails or loses the position queues only its own key for deletion. Provider calls share a 55 s deadline: a transcription that runs out of time saves the segment as `failed` with its audio kept. | 400 (fields missing, `endMs` before `startMs`, not audio, empty); 403; 404; 409 "This lecture is already published."; 413; 429; 502 when storage fails |
| POST | `/api/lectures/[lectureId]/end` | Teacher | `EndLectureRequest` (`recordedParts`: how many positions the recorder used, empty parts included; 0 when left out) → `200 EndLectureResponse` (the lecture and the server's `coverage`). Seals the recording: `recording` becomes `draft`, and `recorded_parts` becomes the largest of its stored value, `recordedParts` and the highest stored position + 1, so it only grows. Repeatable on a draft; a published lecture is returned unchanged. | 400 for a malformed body; 403; 404 |
| POST | `/api/lectures/[lectureId]/publish` | Teacher. Rate limit `teacherModelCall`. | `PublishLectureRequest` (`acceptGaps`, false when left out) → `200 LectureResponse`, status `published`. A draft with missing positions or failed parts (`hasRecordingGaps` in `src/contracts/teacher.ts`) is published only with `acceptGaps: true`; silent parts are not gaps. Embeds segments that have text but no embedding, within a 55 s deadline; publishing a published lecture again repairs missing embeddings and skips the gap check. Builds the glossary after the response. | 400 for a malformed body; 403; 404; 409 "End the class before publishing it."; 409 "This lecture has no recorded audio to share." when it has no segments; 409 naming the gaps ("This recording has 1 part missing and 2 parts without captions. Confirm the gaps to share it anyway."); 429; 503 `key_not_set` (embeddings; stays a draft); 502 |
| POST | `/api/lectures/[lectureId]/retranscribe` | Teacher. Rate limit `segmentUpload`, the same counter as segment uploads. | → `200 RetranscribeResponse` (`coverage`). Transcribes each segment that isn't `transcribed` again from its stored audio, with the class glossary, and saves its text, lines and embedding. Works through segments in order until a 55 s deadline and returns the coverage so far; call again while `failedParts > 0`. A segment that fails again is left as it was. | 403; 404; 409 "This lecture is already published."; 429; 503 `key_not_set` (speech-to-text) |
| POST | `/api/lectures/[lectureId]/unpublish` | Teacher | → `200 LectureResponse`; `published` becomes `draft` with `publishedAt` null, and students stop seeing it. Questions, doubts and progress are kept; the lecture's glossary is dropped and rebuilt when it is published again. | 403; 404; 409 "This lecture isn't shared." |
| GET | `/api/lectures/[lectureId]` | Teacher, or member when published | → `200 GetLectureResponse` (lecture and its segments in order) | 404 |
| PATCH | `/api/lectures/[lectureId]` | Teacher | `UpdateLectureRequest` (`topic`, trimmed) → `200 LectureResponse`; any status | 400; 403; 404 |
| DELETE | `/api/lectures/[lectureId]` | Teacher | → `204`. Discards a `recording` or `draft` lecture with its segments and lines, and queues its audio files for deletion in the same transaction; the queue drains after the response. | 404 (also for students); 409 "Shared lectures can't be discarded." |
| GET | `/api/audio/[...key]` | Signed in; the key is a segment's stored audio, in a lecture visible to the caller. Stored files no segment points to are 404. | Optional `Range: bytes=start-end` → `200` or `206` audio with `Accept-Ranges`, `Content-Range`, `Cache-Control: private` | 400 invalid key; 404; 416 with `Content-Range: bytes */size`; 502 when storage fails |

Segment and audio-chunk `audioUrl` fields already point at `/api/audio/…`.

## Key moments

Contracts: `src/contracts/moments.ts`. Students get only titled moments, at most `MAX_KEY_MOMENTS` (3), in `StudentLectureView.keyMoments`; the teacher gets every moment in `LectureOverview.keyMoments`.

| Method | Path | Caller | Request → response | Errors |
| --- | --- | --- | --- | --- |
| POST | `/api/lectures/[lectureId]/moments` | Teacher, any status | `CreateKeyMomentRequest` (`atMs`, `title` or null; the recorder's **Mark moment** sends null) → `201 KeyMomentResponse` | 400; 403; 404; 409 when it would be a 4th titled moment |
| PATCH | `/api/lectures/[lectureId]/moments/[momentId]` | Teacher | `UpdateKeyMomentRequest` (`title`, 1–80 characters) → `200 KeyMomentResponse`; titles or renames the moment | 400; 403; 404; 409 when it would be a 4th titled moment |
| DELETE | `/api/lectures/[lectureId]/moments/[momentId]` | Teacher | → `204` | 403; 404 |

## Student: listening, asking, rating and voting

Contracts: `src/contracts/student.ts`, `src/contracts/questions.ts`.

| Method | Path | Caller | Request → response | Errors |
| --- | --- | --- | --- | --- |
| POST | `/api/lectures/[lectureId]/progress` | Member | `SaveProgressRequest` (`positionMs`, where to resume; `listenedDeltaMs`, uninterrupted playback since the last save, at most an hour, 0 when left out) → `204`. The delta is added to the listened time, which is capped at the lecture's length and never goes down. Accepts a `text/plain` body, so `navigator.sendBeacon` works. | 400; 403; 404 |
| POST | `/api/classes/[classId]/questions/transcribe` | Member. Rate limit `transcription`. | Multipart: `audio` file → `200 TranscribeQuestionResponse` with `Server-Timing: stt, total` | 400; 403; 404; 413; 429; 503 `key_not_set` (speech-to-text); 502 |
| POST | `/api/lectures/[lectureId]/questions` | Member. Rate limit `question`. | `AskAboutLectureRequest` (`requestId`, `text`, `heardText`, `contextLineId` or null, `followUpOf` or null, null when left out) → `201 MyQuestionResponse` with `Server-Timing: embed, retrieve, llm, total`. The answer is in the student's answer language and cites one line. When no line supports one (the model names no line, or a label that isn't one of the lines, or the cited line was deleted before the save), or the lecture has no transcript, `citedLine` is null and `abstainReason` says why: `captions_incomplete` when some part is missing or failed, else `no_match`. `answer` is then a fixed message for that reason, never the model's text; an empty transcript is answered before any embedding call. If embedding or vector search fails and there is a `contextLineId`, the answer comes from the lines around it. `followUpOf` is the student's own earlier question on this lecture ("Try a simpler explanation"): the follow-up keeps its parent's context line, answers only from the lines around the parent's context and cited lines, and the prompt carries the parent's question and answer. A follow-up isn't counted as an ask anywhere (line ask counts, the lecture's ask count, questions by minute). Embeddings and the model share a 55 s deadline. A `requestId` the student already used → `200 MyQuestionResponse` with the question it created, checked before the rate limit and the model, so a retry spends no quota; two simultaneous requests with one id save one question. | 400 (also a follow-up with a `contextLineId` other than its parent's); 403; 404 when the lecture, the context line or the parent question isn't found; 429; 503 `key_not_set` (embeddings or language model); 502 |
| PATCH | `/api/questions/[questionId]` | The student who asked, while a member of the class | `QuestionOutcomeRequest` (`understood` or `still_unclear`) → `200 MyQuestionResponse`. Private feedback: `understood` sets status `resolved`, `still_unclear` sets `unclear`, and neither shares anything with the class. Only an `answered` question can be rated. | 400; 403; 404 (also after the student leaves the class; rejoining restores it); 409 "You already rated this answer." |
| POST | `/api/questions/[questionId]/share` | The student who asked, while a member of the class | `ShareQuestionRequest` (`text`, the wording the student edited) → `200 MyQuestionResponse` with `sharedWithClass: true`. Adds the question to the lecture's class doubts without the student's name, with the question's context and cited lines; Echo's answer stays private. Allowed from status `answered` or `unclear`, and again after the doubt was removed or hidden. | 400; 403; 404 (another student's question, a lecture that isn't shared, or a class the student left); 409 "You already asked your class about this." or "You marked this answer as understood." |
| PUT | `/api/doubts/[doubtId]/vote` | Member, not the doubt's author | → `200 ClassDoubtResponse`; repeating it is a no-op | 403; 404; 409 "This is your doubt." |
| DELETE | `/api/doubts/[doubtId]/vote` | Same as PUT | → `200 ClassDoubtResponse` | 403; 404; 409 "This is your doubt." |
| DELETE | `/api/doubts/[doubtId]` | The doubt's author while a member (**Remove from class**), or the class's teacher (**Hide from class**) | → `204`. Deletes the doubt with its votes and any teacher reply. The author's question keeps its status and is private again (`sharedWithClass: false`); nothing records a hide. Unlike votes, it doesn't require the lecture to be shared. | 403 for another member; 404 |

No response identifies a doubt's author; `postedByMe` and `votedByMe` are relative to the caller. `ClassDoubt` has no `answer`: classmates get the shared wording, the cited line and `teacherReply`, never Echo's answer to the author. `MyQuestion.teacherReply` is the reply on the doubt the question was shared as.

## Teacher: class doubts and replies

Contracts: `src/contracts/teacher.ts`, `src/contracts/doubts.ts`.

| Method | Path | Caller | Request → response | Errors |
| --- | --- | --- | --- | --- |
| PUT | `/api/doubts/[doubtId]/cleared` | Teacher | → `200 TeacherClassDoubtResponse`, marks it "taken up in class"; repeating it keeps the first time | 403; 404 |
| DELETE | `/api/doubts/[doubtId]/cleared` | Teacher | → `200 TeacherClassDoubtResponse`, undoes it | 403; 404 |
| PUT | `/api/doubts/[doubtId]/reply` | Teacher | `TeacherReplyRequest` (`text`, trimmed, 1–600 characters) → `200 TeacherClassDoubtResponse`; replaces any earlier reply and sets `repliedAt` | 400; 403; 404 |
| DELETE | `/api/doubts/[doubtId]/reply` | Teacher | → `200 TeacherClassDoubtResponse` without a reply | 403; 404 |

"Replied in Echo" (`teacherReply`) and "Discussed in class" (`cleared`) are separate states; either takes a doubt off **Needs a reply**. The teacher hides a doubt with `DELETE /api/doubts/[doubtId]` (above).

## Teach-back: "Try a new example"

Contracts: `src/contracts/teacher.ts` (`PracticePutRequest`, `PracticePutResponse`), `src/contracts/student.ts` (`PracticeAttemptRequest`, `PracticeAttemptResponse`, `StudentPractice`).

| Method | Path | Caller | Request → response | Errors |
| --- | --- | --- | --- | --- |
| PUT | `/api/lectures/[lectureId]/practice` | Teacher | `PracticePutRequest` (`question`, `answer`, both trimmed; `change`: `wording` or `new_question`) → `200 PracticePutResponse` (`practice`, `revision`). Creates the lecture's one question at revision 1, in any status, or edits it: `wording` keeps the revision and its tries; `new_question` moves to the next revision, whose answer each student sees only after trying it. `change` is ignored on create. | 400; 403; 404 |
| DELETE | `/api/lectures/[lectureId]/practice` | Teacher | → `204`. Deletes the question and every try at it; repeating it is a no-op. | 403; 404 |
| POST | `/api/lectures/[lectureId]/practice/attempt` | Member, published lecture | `PracticeAttemptRequest`, each with the `revision` the student saw: `{ revision, response }` records the student's try, replacing an earlier one at that revision and clearing its rating; `{ revision, selfAssessment }` (`got_it`, `partly`, `not_yet`) rates it. → `200 PracticeAttemptResponse` (`practice`, now with the teacher's `answer`). | 400; 403; 404 (also when the lecture has no practice question); 409 "The teacher has changed this practice question. Reload to see the new one." for a stale revision; 409 "Try the question before comparing your answer." |

The teacher's answer reaches a student only once that student has tried the current revision: `StudentLectureView.practice.answer` is null until then, and a try at an earlier revision isn't shown. Teachers see counts of tries at the current revision only (`TeacherPracticeSummary`), never who tried or what they wrote.

## Routes the browser doesn't call

`GET /api/lectures/[lectureId]` has no caller in `src/app`; screens read the same data on the server. The e2e scripts use `GET /api/classes` and `GET /api/lectures/[lectureId]`.
