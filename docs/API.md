# API

Every route lives under `src/app/api/**/route.ts`. Request and response shapes are zod schemas in `src/contracts/`; this page names them and does not repeat their fields. Bodies are JSON unless marked multipart.

## Conventions

- **Errors** are `ApiError` (`src/contracts/common.ts`): `{ "error": { "code", "message" } }`. `message` is written for the user and safe to show.
- **Auth.** The session is the `echo_session` cookie set by `POST /api/session`. A missing or invalid session is 401 `unauthenticated`.
- **Role.** A route for the other role is 403 `forbidden`.
- **Ownership.** "Teacher of the class" means the class's `teacher_id` is the caller; "member" means the caller has joined the class. An id that is malformed, unknown, or not visible to the caller is 404 `not_found`; the API never says which.
- **Students and lectures.** Students see only `published` lectures and their segments and audio.
- **Unexpected failures** (every route except `GET /api/health` and `/api/session`): 503 `database_unavailable` when the database is unreachable, 401 `unauthenticated` (cookie cleared) when the session's user no longer exists, else 500 `internal`. See [ARCHITECTURE.md](ARCHITECTURE.md#error-mapping).
- **Provider keys.** A missing key is 503 `key_not_set`; a provider failure is 502 `provider_error`.
- **Rate limits** return 429 `rate_limited`. Limits are in [ARCHITECTURE.md](ARCHITECTURE.md#rate-limits).
- **Multipart uploads** must send `Content-Length`; a missing one, or one over 4,064,000 bytes, is 413 before the body is read. The audio file itself may be at most 4,000,000 bytes (`MAX_AUDIO_UPLOAD_BYTES`), below Vercel's request body limit. Accepted audio types are `audio/webm`, `audio/ogg`, `audio/mp4`, `audio/mpeg` and `audio/wav`.

## Session, profile and health

Contracts: `src/contracts/session.ts`, `src/contracts/health.ts`.

| Method | Path | Caller | Request → response | Notable errors |
| --- | --- | --- | --- | --- |
| GET | `/api/session` | Anyone | → `200 GetSessionResponse` (`user` is null when signed out) | |
| POST | `/api/session` | Anyone | `SignInRequest` → `200 SignInResponse`, sets the cookie. Creates a new user on every call. | 400 `invalid_request`; 503 `database_unavailable` when there is no database or the insert fails |
| DELETE | `/api/session` | Anyone | → `204`, clears the cookie | |
| PATCH | `/api/me` | Signed in, either role | `UpdateProfileRequest` → `200 UpdateProfileResponse` (`homeLanguage` null = English only) | 400; 404 when the user no longer exists |
| GET | `/api/health` | Anyone | → `200 HealthResponse`, always 200, `Cache-Control: no-store` | |

## Classes

Contracts: `src/contracts/classes.ts`.

| Method | Path | Caller | Request → response | Notable errors |
| --- | --- | --- | --- | --- |
| GET | `/api/classes` | Signed in | → `200 ListClassesResponse`: classes the teacher teaches, or the student has joined | |
| POST | `/api/classes` | Teacher | `CreateClassRequest` → `201 CreateClassResponse` with a new 6-character code | 400; 403 |
| POST | `/api/classes/join` | Student | `JoinClassRequest` (code is trimmed and upper-cased) → `200 JoinClassResponse`. Joining twice is a no-op. | 400; 403; 404 "No class has that code." |
| GET | `/api/classes/[classId]` | Teacher of the class or member | → `200 GetClassResponse` | 404 |

## Lectures and segments

Contracts: `src/contracts/lectures.ts`, `src/contracts/segments.ts`, `src/contracts/glossary.ts`.

| Method | Path | Caller | Request → response | Notable errors |
| --- | --- | --- | --- | --- |
| GET | `/api/classes/[classId]/lectures` | Teacher of the class or member | → `200 ListLecturesResponse`, newest first; students get published lectures only | 404 |
| POST | `/api/classes/[classId]/lectures` | Teacher of the class | `StartLectureRequest` → `201 LectureResponse`, status `recording` | 400; 403; 404 |
| GET | `/api/lectures/[lectureId]` | Teacher of the class, or member when published | → `200 GetLectureResponse` (lecture and its segments in order) | 404 |
| POST | `/api/lectures/[lectureId]/segments` | Teacher of the class. Rate limit `segmentUpload`, per teacher and lecture. | Multipart: `audio` file plus `UploadSegmentFields` → `200 UploadSegmentResponse`. Uploading a position again returns the saved segment, transcribing it if it never was. | 400 (fields missing, `endMs` before `startMs`, not audio, empty); 403; 404; 409 "This lecture is already published."; 413; 429; 502 when storage fails |
| DELETE | `/api/segments/[segmentId]` | Teacher of the class | → `204`, deletes the segment and its audio | 403; 404 |
| POST | `/api/lectures/[lectureId]/end` | Teacher of the class | → `200 LectureResponse`; `recording` becomes `draft`, other statuses are returned unchanged | 403; 404 |
| POST | `/api/lectures/[lectureId]/publish` | Teacher of the class. Rate limit `teacherModelCall`. | → `200 LectureResponse`, status `published`. Embeds segments that have text but no embedding; publishing again repairs gaps. Builds the glossary after the response. | 403; 404; 409 "End the class before publishing it."; 429; 503 `key_not_set` (embeddings; stays a draft); 502 |
| POST | `/api/lectures/[lectureId]/glossary` | Teacher of the class; lecture published. Rate limit `teacherModelCall`. | → `200 BuildGlossaryResponse`, the terms this lecture owns | 403; 404; 409 "Publish the lecture first."; 429; 503 `key_not_set` (language model); 502 |
| GET | `/api/audio/[...key]` | Signed in, and the key's lecture is visible to the caller | Optional `Range: bytes=start-end` → `200` or `206` audio with `Accept-Ranges`, `Content-Range`, `Cache-Control: private` | 400 invalid key; 401; 404; 416 with `Content-Range: bytes */size`; 502 when storage fails |

Segment and reference `audioUrl` fields already point at `/api/audio/…`.

## Questions and answers

Contracts: `src/contracts/questions.ts`.

| Method | Path | Caller | Request → response | Notable errors |
| --- | --- | --- | --- | --- |
| POST | `/api/classes/[classId]/questions/transcribe` | Student member. Rate limit `transcription`. | Multipart: `audio` file → `200 TranscribeQuestionResponse` with `Server-Timing: stt, total` | 400; 403; 404; 413; 429; 503 `key_not_set` (speech-to-text); 502 |
| POST | `/api/classes/[classId]/questions` | Student member. Rate limit `question`. | `AskQuestionRequest` → `200 AskQuestionResponse` (`from_class`, `from_teacher` or `not_covered`) with `Server-Timing: embed, retrieve, llm, total` | 400, including when only one of `parentQuestionId` and `followUp` is set; 403; 404 when the parent isn't the caller's question in this class; 409 "That question has no answer to follow up on."; 429; 503 `key_not_set` (embeddings or language model); 502 |
| POST | `/api/questions/[questionId]/textbook` | Student who asked the question. Rate limit `question`. | → `200 TextbookAnswerResponse` (`from_textbook`). A stored answer is returned without a new model call. | 403; 404; 409 "That question was already answered from class."; 429; 503 `key_not_set`; 502 |
| GET | `/api/lectures/[lectureId]/questions` | Teacher of the class | → `200 ListReviewedQuestionsResponse`: up to 200 root questions whose answers cited this lecture, newest first. No student identity. | 403; 404 |
| PUT | `/api/questions/[questionId]/teacher-answer` | Teacher of the question's class; root questions only | `CorrectAnswerRequest` → `200 CorrectAnswerResponse` | 400; 403; 404, including for follow-ups |

## Doubt Wall

Contracts: `src/contracts/doubts.ts`. No response identifies a doubt's author; `postedByMe` and `meTooByMe` are relative to the caller.

| Method | Path | Caller | Request → response | Notable errors |
| --- | --- | --- | --- | --- |
| GET | `/api/classes/[classId]/doubts` | Teacher of the class or member | → `200 DoubtWallResponse`: approved FAQs of published lectures, and up to 100 doubts by "Me too" count, then newest | 404 |
| POST | `/api/classes/[classId]/doubts` | Student member | `PostDoubtRequest` (one of the caller's own questions in this class) → `201 DoubtResponse`; the doubt's text is the question's final text | 400; 403; 404 class or question; 409 "Only new doubts can be posted, not follow-ups."; 409 "This doubt is already on the wall." |
| PUT | `/api/doubts/[doubtId]/me-too` | Student member of the doubt's class, not its author | → `200 DoubtResponse`; repeating it is a no-op | 403; 404; 409 "This is your doubt." |
| DELETE | `/api/doubts/[doubtId]/me-too` | Same as PUT | → `200 DoubtResponse` | 403; 404; 409 "This is your doubt." |
| DELETE | `/api/doubts/[doubtId]` | Teacher of the doubt's class | → `204`; its votes are deleted with it | 403; 404 |

## Insights and FAQs

Contracts: `src/contracts/insights.ts`, `src/contracts/faqs.ts`.

| Method | Path | Caller | Request → response | Notable errors |
| --- | --- | --- | --- | --- |
| GET | `/api/lectures/[lectureId]/insights` | Teacher of the class | → `200 LectureInsightsResponse`: doubt counts per 5-minute bucket and every FAQ of the lecture | 403; 404 |
| POST | `/api/lectures/[lectureId]/faqs/draft` | Teacher of the class. Rate limit `teacherModelCall`. | → `200 DraftFaqsResponse`: every FAQ of the lecture after replacing drafts; approved FAQs are kept | 403; 404; 409 "Echo needs at least 2 student questions from this lecture to draft FAQs."; 429; 503 `key_not_set` (language model); 502 |
| PATCH | `/api/faqs/[faqId]` | Teacher of the FAQ's class | `UpdateFaqRequest` (question, answer, or both) → `200 FaqResponse` | 400; 403; 404 |
| DELETE | `/api/faqs/[faqId]` | Teacher of the FAQ's class | → `204` | 403; 404 |
| POST | `/api/faqs/[faqId]/approve` | Teacher of the FAQ's class | → `200 FaqResponse`, status `approved`; approving again keeps the first `approvedAt` | 403; 404 |
