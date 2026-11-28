# Architecture

Echo is one Next.js 16 App Router app. Pages and route handlers live in `src/app`; server logic lives in `src/server`; every API shape and closed value set is a zod schema in `src/contracts`. It ships as one container (standalone output) or deploys to Vercel.

```mermaid
flowchart LR
  T[Teacher browser<br/>record/] -->|30 s chunks| API
  S[Student browser<br/>ask/] -->|audio, questions| API
  API[Route handlers<br/>src/app/api] --> SRV[src/server/*]
  SRV --> DB[(Postgres + pgvector)]
  SRV --> ST[(Audio storage<br/>S3 / Vercel Blob / disk)]
  SRV --> DG[Deepgram Nova-3<br/>speech-to-text]
  SRV --> GM[Gemini<br/>chat + embeddings]
```

Module names below are files under `src/server/` unless a path says otherwise.

## Request flows

### Recording a lecture

1. **Start.** The teacher submits a topic on the record screen (`src/app/classes/[classId]/record/recorder.tsx`). The browser asks for the mic, then `POST /api/classes/[classId]/lectures` creates the lecture with status `recording`.
2. **Chunk.** `record/chunked-recorder.ts` stops and restarts its `MediaRecorder` every `RECORDING_CHUNK_MS` (30 s) of recorded time, and on every pause, so each chunk is a complete, playable file.
3. **Queue.** `record/upload-queue.ts` saves each chunk to IndexedDB first (`record/pending-chunks.ts`), then uploads it. Failures with no status, 5xx, 408 or 429 retry with backoff from 1 s doubling to 30 s, waking early on the browser's `online` event; other refusals settle the chunk as rejected. Each request aborts after 75 s. A settled chunk leaves IndexedDB.
4. **Upload.** `POST /api/lectures/[lectureId]/segments` checks role, rate limit (`segmentUpload`), `Content-Length` and file type, then calls `lectures/upload-segment.ts`:
   1. If a segment already exists at this position, return it, transcribing it now if it was never transcribed (a retry carries the same bytes).
   2. Store the audio at `lectures/<lectureId>/<position>.<ext>` (`lectures/segment-audio.ts`, `storage/`).
   3. Transcribe with Deepgram, sending the class glossary as key terms (`glossary/glossary-store.ts` `listClassTerms`, then `glossary/match-glossary.ts` `selectKeyTerms`: at most 50 terms and 1,000 characters, newest lecture first).
   4. Embed the transcript (purpose `document`). A failed embedding leaves the vector null; publish fills it.
   5. Insert the segment inside a transaction that locks the lecture row (`lectures/lectures.ts` `insertSegment`). A published lecture accepts no new segments, and the stored audio is deleted.
5. **End.** End class waits for the queue to settle, then `POST /api/lectures/[lectureId]/end` moves the lecture to `draft` and the browser opens the review screen. After 4 failed attempts on one chunk, "Finish without the last part(s)" ends the lecture without waiting while the queue keeps retrying.
6. **Resend.** When the record screen opens and IndexedDB holds chunks for the class, it shows how many weren't sent and uploads them through a new queue.

### Publishing and the glossary

1. `POST /api/lectures/[lectureId]/publish` checks ownership and the `teacherModelCall` rate limit, then calls `lectures/publish-lecture.ts`.
2. A `recording` lecture is refused (409). Otherwise it lists segments with text and no embedding and embeds them in one adapter call (one request per text, four at a time).
3. In one transaction it locks the lecture row, writes the embeddings and sets `status = 'published'` and `published_at` (only from `draft`). Publishing an already published lecture embeds any remaining gaps and changes nothing else.
4. If embedding fails, the lecture stays a draft: 503 `key_not_set` or 502 `provider_error`.
5. After the response, `after()` runs `glossary/build-lecture-glossary.ts`: one Gemini call over the lecture transcript (`glossary/extract-glossary.ts`, at most 30 terms, transcript cut at 400,000 characters). Failures are logged and never undo the publish.
6. `glossary/glossary-store.ts` `replaceLectureTerms` deletes this lecture's terms and inserts the new ones with `on conflict do nothing` on `(class_id, lower(term))`, so a term already taught by another lecture stays owned by that lecture. It sets `lectures.glossary_built_at`.
7. `POST /api/lectures/[lectureId]/glossary` runs the same build on demand (Build glossary).

### Transcribing a student's question

1. The student holds the mic (`ask/use-hold-to-talk.ts`). A speech detector (`audio-capture.ts` `createSpeechDetector`, level 0.08 held for 150 ms) watches the input level. After `SILENT_HOLD_PROMPT_MS` (6 s) without speech the mic shows "I'm listening. Just ask your question." Releasing without speech uploads nothing and counts as not heard. Holds auto-release at 60 s or when the page is hidden.
2. `POST /api/classes/[classId]/questions/transcribe` checks the student is a member, the `transcription` rate limit and the upload size.
3. It reads the student's home language (`users/profile.ts`) and the class glossary in parallel.
4. Deepgram is called with `language_hint=en` plus the home language, and the glossary as `keyterm`s (`adapters/deepgram.ts`). If Deepgram answers 400 while hints or key terms were sent, the adapter logs a warning and retries once without them.
5. `glossary/match-glossary.ts` `correctTranscript` replaces runs of heard words that sound like a glossary term with the term's spelling. A run that sounds about equally like two terms (scores within 0.05) is left as heard and returned as `ambiguity`. See [DECISIONS.md](DECISIONS.md#glossary-correction-with-an-in-house-indian-english-phonetic-matcher) for the scoring.
6. The response carries `heardText`, `correctedText`, `detectedLanguages` and `ambiguity`, plus `Server-Timing: stt, total`.
7. In the browser (`ask/ask-conversation.tsx`), the corrected text is first checked as a reply to an open yes/no prompt (`ask/reply-intent.ts`), then against `MIN_HEARD_WORDS` (3). An ambiguity asks "Did you mean A or B?" before sending.

### Asking a question

`POST /api/classes/[classId]/questions` → `questions/ask-service.ts` `askQuestion`, with dependencies wired in `questions/ask-dependencies.ts`.

1. **Thread.** For a follow-up, load the question and its ancestors (`questions/question-log.ts` `findQuestionThread`, a recursive CTE). The parent must belong to the same student and class and have an answer.
2. **Textbook thread.** If the parent was not covered, the follow-up is answered from the textbook directly and logged as not covered.
3. **Embed.** A new question is embedded (purpose `query`). A follow-up reuses the root question's stored embedding, so it skips the embedding call.
4. **Retrieve, in parallel:**
   - `questions/retrieval.ts`: the top `RETRIEVAL_TOP_K` (3) segments by cosine distance across the class's published lectures, plus at most one more: the nearest segment of a lecture none of the three come from. Exact ranking in a materialized CTE.
   - `questions/teacher-answers.ts`: corrected root questions in the class whose question embedding is within cosine distance 0.35, at most `TEACHER_ANSWERS_TOP_K` (2), each with the segments it cited from published lectures.
5. **Nothing found.** No segments and no corrections: log as not covered without calling the model.
6. **Prompt.** `questions/answer-prompts.ts` labels segments `S1`–`S4` and corrections `T1`–`T2`. The user message is JSON (`segments`, `teacherAnswers`, then `question` or `followUp`); the instructions say everything inside it is data. History is the root turn plus the latest turns, six at most. The reply must be JSON `{answer, segments, teacherAnswers}` constrained to the given labels; `maxOutputTokens` is 1024.
7. **Parse.** `questions/answer-parsing.ts` keeps only labels it handed out, each once, in the model's order. Unparseable JSON is a 502. An answer of `NONE`, an empty answer, or one citing nothing is not covered.
8. **Outcome:**
   - cited segments (with or without `T` labels): `from_class` with up to `MAX_ANSWER_REFERENCES` (2) references, `checkedByTeacher` true when a correction was used; a correction's own cited segments count as references;
   - only `T` labels: `from_teacher`, logged with the segments behind the corrections it used, so teachers still see it in Insights;
   - otherwise `not_covered`.
9. **Log.** `logQuestion` inserts the question (root questions keep their embedding; follow-ups keep `follow_up_kind`) and one `question_segments` row per reference with its `rank` (1 = most relevant), in one transaction. Failed asks are not logged.
10. **Respond.** `AskQuestionResponse` plus `Server-Timing: embed, retrieve, llm, total`.
11. **Not covered.** The browser offers a textbook answer. `POST /api/questions/[questionId]/textbook` asks the model from general knowledge and stores the answer with `coalesce`, so concurrent requests agree.
12. **In the browser.** `ask/builds-on.ts` orders two references from different days as the later class first and adds "This builds on the 29 October class." (same-day pairs get no line). `ask/use-speech.ts` speaks the answer, then the post-doubt prompt.

### Teacher correction loop

1. Insights lists root questions whose answers cited the lecture (`questions/reviewed-questions.ts` `listReviewedQuestions`); the class home lists not-covered root questions (`listNotCoveredQuestions`).
2. Edit answer sends `PUT /api/questions/[questionId]/teacher-answer`. `questions/correct-answer.ts` sets `teacher_answer` and `teacher_corrected_at` together, only on a root question in a class the teacher teaches. A check constraint keeps the two columns both set or both null.
3. The next question in that class whose embedding is within 0.35 of the corrected question's embedding receives the correction as a `T` label (step 4 of asking). The prompt tells the model to follow the teacher where a segment disagrees.

### Doubt Wall

1. After Echo answers a new question, or after the student accepts or declines a textbook answer, the browser offers to post it (never for follow-ups or a question already posted). `POST /api/classes/[classId]/doubts` takes only a `questionId`.
2. `doubts/doubt-wall.ts` `postDoubt` requires the question to be the student's own, in this class, and not a follow-up. It copies the question's `final_text` into the doubt. `doubts_question_unique` makes a second post a 409.
3. **Anonymity boundary.** `selectDoubtsFor(viewerId)` never selects `author_id`. It computes `postedByMe` as `author_id = viewer` and `meTooByMe` from the viewer's vote. No contract has an author field, so neither students nor the teacher can learn who posted.
4. "Me too" is `PUT` / `DELETE /api/doubts/[doubtId]/me-too`. The voter must be a member of the doubt's class and not its author; the vote's primary key `(doubt_id, user_id)` makes a repeat a no-op.
5. The wall lists up to 100 doubts by "Me too" count, then newest. Approved FAQs from the class's published lectures are pinned above them.
6. The teacher can remove a doubt (`DELETE /api/doubts/[doubtId]`); its votes cascade.

### Insights

`insights/lecture-insights.ts` `findLectureInsights`:

1. Take root questions (follow-ups excluded) that cited a segment of this lecture.
2. Count each question once, at its best-ranked cited segment from this lecture (`distinct on (q.id) … order by qs.rank`).
3. Bucket by `start_ms / (INSIGHT_BUCKET_MINUTES × 60,000)`, 5-minute buckets.
4. `insights/buckets.ts` `fillBuckets` adds zero buckets from the start to the lecture's last `end_ms`.
5. The page shows the chart; a bar links to `?stretch=N`, which filters the answer list to questions whose cited segment from this lecture falls in that stretch.

Not-covered questions cite nothing, so they appear on the class home, not in Insights.

### FAQ drafts

1. `POST /api/lectures/[lectureId]/faqs/draft` checks ownership and the `teacherModelCall` rate limit.
2. `faqs/faq-store.ts` `loadFaqDraftMaterial` loads, in parallel:
   - up to 30 root questions that cited the lecture, grouped by `lower(trim(final_text))`, each weighted 1 plus the "Me too" count on its posted doubt, carrying the teacher's corrected answer when there is one, else Echo's;
   - up to 12 lecture segments those questions cited most;
   - the questions of FAQs already approved.
3. Fewer than `MIN_QUESTIONS_FOR_FAQ_DRAFT` (2) questions is a 409, without a model call.
4. `faqs/draft-faqs.ts` labels questions `Q1…` and asks Gemini for at most `MAX_DRAFT_FAQS` (5) FAQs, each listing the labels it answers. Drafts citing no known label are dropped. `asked_count` is the sum of the cited questions' weights.
5. `replaceDraftFaqs` locks the lecture, deletes its drafts, inserts the new ones and keeps approved FAQs.
6. Approve sets `status = 'approved'` and keeps the first `approved_at`; approved FAQs of published lectures appear on the Doubt Wall.

### Offline and on-device storage

| What | Where it lives | Survives a reload | How it is resent |
| --- | --- | --- | --- |
| Recorded lecture chunks | IndexedDB database `echo`, store `pending-chunks`, key `[lectureId, position]`, index `classId` | Yes | On the next visit to the class's record screen |
| A student's question audio or request | Memory (`ask/send-when-online.ts`) | No | Retries with backoff while offline, waking on `online`, and stops when the conversation unmounts |

The recorder also asks for `navigator.storage.persist()` when a class starts. There is no service worker.

## Data model

Schema: `src/db/schema.ts`. Migrations: `drizzle/0000_init.sql`, `0001_segment_transcription.sql`, `0002_features.sql`. Every id is a random UUID; every table has `created_at`.

| Table | Key columns | References (on delete) |
| --- | --- | --- |
| `users` | `name`, `role` (`teacher` / `student`), `home_language` (null = English only) | |
| `classes` | `name`, `code` (6 chars, `^[A-Z0-9]{6}$`, unique) | `teacher_id` → users (cascade) |
| `memberships` | PK `(class_id, user_id)`, `joined_at` | class (cascade), user (cascade) |
| `lectures` | `topic`, `status` (`recording` / `draft` / `published`), `started_at`, `ended_at`, `published_at`, `glossary_built_at` | class (cascade) |
| `segments` | `position` (unique per lecture), `start_ms`, `end_ms`, `text`, `transcription` (`transcribed` / `key_not_set` / `failed`), `audio_path`, `embedding vector(1536)` | lecture (cascade) |
| `questions` | `heard_text`, `final_text`, `answer`, `not_covered`, `follow_up_kind` (`simpler` / `example` / `deeper`), `embedding vector(1536)` (root questions only), `teacher_answer`, `teacher_corrected_at` | class (cascade), `student_id` → users (cascade), `parent_question_id` → questions (cascade) |
| `question_segments` | PK `(question_id, segment_id)`, `rank` | question (cascade), segment (cascade) |
| `doubts` | `text` (copied from the question), unique `question_id` | class (cascade), `question_id` → questions (set null), `author_id` → users (cascade) |
| `doubt_votes` | PK `(doubt_id, user_id)` | doubt (cascade), user (cascade) |
| `faqs` | `question`, `answer`, `status` (`draft` / `approved`), `asked_count`, `approved_at` | lecture (cascade) |
| `glossary_terms` | `term`, unique `(class_id, lower(term))` | class (cascade), lecture (cascade) |
| `rate_limits` | PK `(key, window_start)`, `count` | |

Constraints and indexes worth knowing:

- `segments_time_range`: `start_ms >= 0 and end_ms >= start_ms`.
- `segments_embedding_hnsw_idx`: HNSW cosine index on `segments.embedding`. Retrieval deliberately bypasses it (see [DECISIONS.md](DECISIONS.md#exact-retrieval-in-a-materialized-cte)).
- `questions_teacher_correction_pair`: `teacher_answer` and `teacher_corrected_at` are both null or both set.
- `questions_follow_up_has_parent`: `follow_up_kind` needs a `parent_question_id`.
- `questions_class_teacher_answer_idx`: partial index on `class_id` where `teacher_answer is not null`, for the correction lookup.
- `doubts_question_unique`: one doubt per question.
- `glossary_terms_class_lower_term_unique`: one copy of a term per class, case-insensitive.
- Deleting a user deletes their classes, lectures, segments, questions, doubts and votes by cascade. Lecture audio files are deleted only through `DELETE /api/segments/[segmentId]`.

## Adapters

Providers sit behind the interfaces in `src/contracts/adapters.ts` and are returned by `src/server/adapters/index.ts`.

| Interface | Implementation | Notes |
| --- | --- | --- |
| `SpeechToText` | `adapters/deepgram.ts` | Pre-recorded `POST /v1/listen` with `model` (`nova-3`), `language` (`multi`), `smart_format`, optional `language_hint` and `keyterm`. 40 s timeout. One retry without hints and key terms on a 400. |
| `LanguageModel` | `adapters/gemini.ts` | Gemini Interactions API, `store: false`, JSON schema output when requested, `max_output_tokens` from the caller, `thinking_level` from `GEMINI_THINKING_LEVEL`. 30 s timeout. |
| `Embeddings` | `adapters/gemini.ts` | One `embedContent` request per text, 4 at a time, `outputDimensionality` 1536, with the query or document prefix for the purpose. |

Gemini calls retry a 429 or 503 twice, after about 0.4 s and 1.2 s plus up to 50% jitter. Each adapter reads its key at call time and returns `{ ok: false, reason: "key_not_set", missing }` without one, so routes answer 503 `key_not_set` and pages show a "key not set" notice. Provider failures are `provider_error` and become 502s.

## Storage

`storage/index.ts` picks the backend on every call, from the environment:

1. **S3-compatible** when all five `S3_*` variables are set.
2. **Vercel Blob** (private) when `BLOB_READ_WRITE_TOKEN` is set, or `VERCEL_OIDC_TOKEN` and `BLOB_STORE_ID` are (a connected store on Vercel).
3. **Local disk** under `AUDIO_STORAGE_DIR` (default `./data/audio`).

A partial S3 configuration, or local disk on Vercel, yields a warning in `/api/health` and the status banner. Keys are validated relative paths (`storage/keys.ts`). Audio is only ever served through `GET /api/audio/[...key]`, which maps the key back to its lecture and applies the same visibility as the lecture itself (teacher: any status; student: published lectures of joined classes). It honours single byte ranges with 206 and `Content-Range`, and answers 416 past the end.

## Sessions

- Sign-in (`POST /api/session`) inserts a new `users` row and sets the `echo_session` cookie. There is no password.
- The cookie is `base64url(payload).base64url(HMAC-SHA256)` over `{userId, name, role, iat}` (`auth/session-token.ts`), valid for 30 days, `httpOnly`, `sameSite=lax`, and `secure` when the request arrived over HTTPS (so it still works on `http://localhost`).
- The secret is `SESSION_SECRET`, or a random per-process secret when unset (`auth/session-secret.ts`). Under Docker, `docker-entrypoint.sh` generates one into `/data/secrets/session-secret` on the `secrets` volume when the variable is unset, so the app always sees it as configured.
- Pages call `requireSession()`, which redirects to `/` when signed out. Routes call `getSession()` and answer 401.

## Authorization

Every class-scoped query joins through `classes.teacher_id` (teacher) or `memberships` (student) for the signed-in user; `server/classes/access.ts` `findAccessibleClass` and `server/lectures/lectures.ts` `findLecture` are the two gates. Students see only `published` lectures (`lectures/visibility.ts`). Anything the user may not see is reported as 404, the same as something that doesn't exist.

## Rate limits

`http/rate-limit.ts` `enforceRateLimit(name, subject)` upserts a counter into `rate_limits` keyed `name:subject` for the current fixed window and answers 429 `rate_limited` ("Too many requests. Wait a minute and try again.") once the count passes the limit. About 1 call in 100 also deletes windows older than a day. Any database error lets the request through.

| Name | Limit | Subject | Routes |
| --- | --- | --- | --- |
| `question` | 30 per minute | student | `POST /api/classes/[classId]/questions`, `POST /api/questions/[questionId]/textbook` |
| `transcription` | 30 per minute | student | `POST /api/classes/[classId]/questions/transcribe` |
| `segmentUpload` | 20 per minute | teacher and lecture | `POST /api/lectures/[lectureId]/segments` |
| `teacherModelCall` | 10 per hour | teacher | publish, build glossary, draft FAQs |

## Error mapping

All errors are `ApiError` (`{ error: { code, message } }`, `src/contracts/common.ts`), built by `http/api-error.ts`. Routes return their expected outcomes explicitly (400, 403, 404, 409 and so on). Anything they did not expect goes to `http/route-failure.ts` `failureResponse`, which walks the error's `cause` chain:

| Cause | Response |
| --- | --- |
| `DATABASE_URL` not set, a network error (`ECONNREFUSED`, `ETIMEDOUT`, …), SQLSTATE class `08`, `57P01`–`57P03`, `53300`, or a "connection terminated" message | 503 `database_unavailable` |
| Foreign-key violation (`23503`) on a `*_users_id_fk` constraint: the signed-in user no longer exists | 401 `unauthenticated`, and the cookie is cleared |
| Anything else | 500 `internal`, logged |

Routes that call providers set `maxDuration = 60` (segments, transcribe, questions, publish, glossary, FAQ draft). The Deepgram timeout (40 s) keeps a slow transcription inside that limit, so the chunk is saved as `failed` rather than lost.
