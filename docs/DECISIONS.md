# Decisions

Short records of the choices that shape Echo: the context, what was decided, and what it costs. Constants named here are in `src/contracts/enums.ts` or in the module cited. Module paths are under `src/server/` unless they start with `src/`.

## Lecture Replay

The UI rebuild changed the product: a student replays a lecture as a transcript synced to its audio, asks about a line, and marks the answer understood or still unclear; teachers see where students got stuck. These decisions came with it.

### Sentence-sized transcript lines, written at upload

- **Context:** The design needs a transcript a student can tap line by line, each line with a time. Deepgram already returned punctuated, timed words, which upload threw away.
- **Decision:** A `transcript_lines` table (`lecture_id`, `segment_id`, `start_ms`, `end_ms`, `text`), written in the same transaction as its segment. The pure `lectures/split-into-lines.ts` ends a line at a sentence end, before it would pass 12 s, or at 28 words. A transcript without word timings becomes one line spanning its segment, and migration 0003 backfilled one such line per existing segment.
- **Consequences:** Lines are as good as Deepgram's punctuation: a teacher who never pauses gets 12 s lines. Old lectures read as 30 s lines until re-recorded. Retrieval still ranks segments, not lines.

### Answers cite a line id

- **Context:** An answer must point at the moment in class that explains it, and that pointer must survive later changes.
- **Decision:** `questions.cited_line_id` and `doubts.cited_line_id` store the line's UUID, not a list index. In the prompt the model sees short labels (`L1`, `L2`…) and its JSON schema only allows the labels it was given; parsing maps a label back to its line (`questions/line-answer-parsing.ts`). No database id reaches the model.
- **Consequences:** Citations stay correct if lines are added or reordered. Deleting a line sets citations to null rather than pointing at the wrong text.

### Retrieval limited to the current lecture

- **Context:** The student is replaying one lecture and asks about it. The old retrieval searched every published lecture of the class.
- **Decision:** `questions/ask-about-lecture.ts` embeds the question, takes the lines of this lecture's 3 nearest segments plus the tapped line and 3 lines either side, and asks Gemini for `{answer, line}` in 2-3 sentences, in the student's answer language: simple English, Hinglish, or Hindi in Devanagari (`questions/line-prompt.ts`).
- **Consequences:** Reuses the verified embedding pipeline and keeps answers grounded in the teacher's words. A question answered in another lecture gets an answer saying this lecture doesn't cover it. `line: null` is how the model says the lecture doesn't cover it; there is no textbook fallback.

### One audio element over blob chunks

- **Context:** A lecture is many 30 s files. WebM from MediaRecorder has no cues, so seeking inside a file that isn't fully loaded is unreliable.
- **Decision:** `src/app/(student)/classes/[classId]/lectures/[lectureId]/use-lecture-player.ts` plays every chunk through one `<audio>`. A lecture position maps to a chunk and offset by binary search (`timeline.ts`). Each chunk is fetched whole and played from an object URL; the next chunk is prefetched, and at most 3 are kept.
- **Consequences:** Seeking is reliable once a chunk has downloaded; a seek into a new chunk waits for its whole file (about 240 KB at 64 kbps). There can be a short gap at a chunk boundary on slow devices.

### Tap-to-talk through Deepgram, not Web Speech

- **Context:** The design has a mic in the ask bar. Browser speech recognition is missing on many Android browsers and can't use the class glossary.
- **Decision:** Keep the transcribe route with Deepgram and glossary key terms and corrections. The mic is tap to start, tap to stop, on the existing `src/app/_shared/use-hold-to-talk.ts` `press`/`release`. The mic closes after each recording, and a 30 ms vibration marks the start.
- **Consequences:** Works wherever `MediaRecorder` does and corrects subject terms. Costs an upload and about half a second of speech-to-text per question. The transcribed text lands in the field for the student to check.

### One write path for the doubt lifecycle

- **Context:** An answer is marked understood or still unclear; a still-unclear question becomes an anonymous class doubt, which the teacher can take up in class.
- **Decision:** `questions.status` (`answered`/`resolved`/`unclear`) plus `lecture_id`, `context_line_id` and `cited_line_id`; `doubts` gained `lecture_id`, `cited_line_id` and `cleared_at`. One route, `PATCH /api/questions/[questionId]` with `{outcome}`, moves only an `answered` question, and `still_unclear` creates the doubt in the same transaction (`questions/question-outcome.ts`). "Taken up in class" is `doubts.cleared_at`.
- **Consequences:** An outcome can't be changed once recorded (409). Doubts can't be posted any other way, so the anonymity rules live in one place.

### Classmate doubt cards show the answer, never the author

- **Context:** A classmate deciding whether to vote needs to see what Echo already answered.
- **Decision:** `ClassDoubt` carries `answer` and `citedLine`, so a classmate can also tap **Hear it from class**. It never carries the author, only `postedByMe` and `votedByMe`.
- **Consequences:** Classmates read each other's answers. The answer is joined from `questions`, so a doubt whose question is deleted shows no answer.

### Anonymity: teachers see counts only

- **Context:** Students won't admit confusion if the teacher or classmates can see who asked.
- **Decision:** No teacher-facing contract has a student field. The teacher sees "Asked N times" per line, vote counts, and "N of M listened"; there is no list of who asked. `doubts.author_id` is stored to enforce rules but never selected.
- **Consequences:** A teacher can't follow up with one student. Every e2e run checks that no reply leaks a student id.

### Your own doubt is left out of Class doubts

- **Context:** A student's own still-unclear question already shows under their doubts, with its status and vote count.
- **Decision:** The lecture screen filters `postedByMe` doubts out of Class doubts and its count.
- **Consequences:** No duplicate rows, and no vote button a student can't use. The server still returns the doubt with `postedByMe`, so another screen could show it.

### Progress in one table

- **Context:** The lecture list shows Continue, New, Done and progress; the teacher sees how many students listened.
- **Decision:** `lecture_progress(user_id, lecture_id, position_ms, updated_at)`. A row means opened. The player saves every 10 s while playing, and by `navigator.sendBeacon` on pause or when the page is hidden. Done is 90% played (`DONE_FRACTION`).
- **Consequences:** One table answers all four questions. A position can lag by up to 10 s if the beacon is lost. "Listened" counts members whose position is past 0.

### Preferences on the account

- **Context:** The design has an app language, an answer language and a text size, and one place to set language.
- **Decision:** `users.app_language` (`en`/`hi`), `answer_language` (`en`/`hinglish`/`hi`) and `text_size` (`S`/`M`/`L`), set through `PATCH /api/me/preferences`. `home_language` is gone: the speech-to-text hint is `hi` when the answer language is Hindi or Hinglish.
- **Consequences:** The server renders the transcript at the right size with no layout shift, and settings follow the student across devices. Students who spoke Tamil or Bengali lose that hint; Deepgram's `multi` still detects them.

### A class is one subject

- **Context:** Indian sections have one teacher per subject.
- **Decision:** `classes.subject` (nullable), set when the class is created.
- **Consequences:** A teacher who teaches two subjects to one section creates two classes. The student class switcher labels a class by its subject when it has one, else by its name.

### Messages split by feature

- **Context:** Several agents built screens at once, and the student UI needs full Hindi.
- **Decision:** `src/i18n/messages/<feature>.ts` each export `{ en, hi }` with the same keys, combined in `src/i18n/messages.ts`. Server code uses `getMessages(language)`; client code uses `useMessages()` under `<I18nProvider>`. Teachers always get English. Hindi screens set `lang="hi"`.
- **Consequences:** No merge conflicts over one big file, and a missing Hindi string fails the typecheck. Every client island ships both languages (see the JS budget below).

### Tailwind tokens, no class utilities

- **Context:** The design comes with exact colours, sizes and fonts.
- **Decision:** Tailwind v4 `@theme` tokens in `src/app/globals.css` with the default palette reset, a three-line `cx`, and variant maps in `src/components/ui`. No clsx, cva or tailwind-merge. Fonts through `next/font`: Literata, Mukta and IBM Plex Mono.
- **Consequences:** Off-token colours don't compile, and there are no styling dependencies. Conflicting classes aren't merged, so building blocks take variants rather than arbitrary class overrides.
- **Hex exceptions:** browsers read some colours outside CSS, so these copy token values by hand: `viewport.themeColor` in `src/app/layout.tsx`, `background_color` and `theme_color` in `src/app/manifest.ts` (`canvas`), and `src/app/icon.svg` (`ink`, `canvas`, `highlight-strong`). The PNG icons in `src/app/apple-icon.png` and `public/icons/` are rendered from `icon.svg`; re-render them when it changes.

### Mukta's Devanagari subset preloads for everyone

- **Context:** Mukta is the body font and covers both scripts. Hindi text rendered in a fallback font first would shift the layout when Mukta arrives.
- **Decision:** Load Mukta with `latin` and `devanagari` subsets, preloaded. IBM Plex Mono is not preloaded.
- **Consequences:** English-only students download the Devanagari font files too. Hindi pages paint in the right font from the start.

### Removed features

- **Context:** The design leaves out several features Echo had, and the owner chose to delete their UI and any route nobody calls.
- **Decision:** Removed: textbook answers, spoken answers and voice yes/no, "Did you mean" chips, teacher Edit answer, FAQs, the class-wide Doubt Wall, the home-language picker, the glossary panel and Build glossary, "builds on", 5-minute Insights, deleting a segment from the review screen, and pausing a recording. Migration 0004 dropped their tables and columns. The glossary stays on the server, where it still corrects speech-to-text.
- **Consequences:** Less to explain and test. A question the lecture doesn't cover gets no answer from outside the class, only the advice to ask the teacher.

### The offline safety net for recordings stays

- **Context:** The design shows no offline states. Losing a class recording is worse than a screen the design didn't draw.
- **Decision:** Keep the IndexedDB chunk store and the upload queue's retries with backoff; the record screen resends left-over chunks on the next visit and reports them in a toast. A student's question is not queued: offline, the ask bar says to ask again when back online.
- **Consequences:** A closed tab or dropped connection never loses recorded audio. Nothing uploads while the page is closed (no service worker).

### `DELETE /api/segments/[segmentId]` stays for e2e clean-up

- **Context:** The review screen no longer deletes segments, but the e2e scripts must delete the audio they upload, and only the server knows how to reach storage.
- **Decision:** Keep the route, teacher of the class only.
- **Consequences:** One route has no UI caller. It doesn't check the lecture's status, so a teacher could delete a segment of a published lecture through the API.

### The lecture route is over its JavaScript budget, knowingly

- **Context:** `docs/FRONTEND.md` sets a 170 KB gzipped client budget. The student lecture route ships 206 KB, because zod and both languages' message catalogs are bundled into every client island.
- **Decision:** Ship it over budget for the demo. The fix is known: pass each island only its feature's catalog from the server, and use `zod/mini` in `callApi`. Deferred until after the demo.
- **Consequences:** A slower first load on cheap phones over 3G until the fix lands.

## Real product wave

The Lecture Replay design had no home, no way into or between classes, and no class or lecture management. These decisions came with filling those gaps.

### The class lives in the URL, not a cookie

- **Context:** A student in several classes needs one class's lectures and doubts at a time, and a link a teacher copies must open the same view for every student.
- **Decision:** Student pages sit under `/classes/[classId]`; each page checks the id against the joined classes. No "current class" is stored anywhere.
- **Consequences:** Links, reloads, the back button and two tabs on different classes all work. Every class page reads the joined classes, cached per request with `React.cache`.

### `/` redirects by role to a home page

- **Context:** Before, `/` sent a student to a combined lecture list and a teacher to their newest class, so neither could see all their classes in one place.
- **Decision:** A signed-in student goes to `/classes` (or `/join` with none) and a teacher to `/teach` (or `/teach/new`). "Echo" in the header links to the same home.
- **Consequences:** One extra tap to reach a lecture. The home pages are where new classes start.

### Unshare instead of deleting a published lecture

- **Context:** Teachers share the wrong recording or want to fix a title; deleting a shared lecture would also delete students' questions, doubts and progress.
- **Decision:** `POST /api/lectures/[lectureId]/unpublish` moves it back to draft and keeps all of that; its glossary terms go and are rebuilt when it is shared again. Shared lectures still can't be discarded.
- **Consequences:** Nothing a student did is lost. Sharing again sets a new `published_at`, so the lecture shows under This week again.

### The proxy only checks that the session cookie exists

- **Context:** A signed-out student opening an invite link must sign in and come back to it. Every page already verifies the session, so verifying it in the proxy as well would duplicate that code for no extra protection.
- **Decision:** `src/proxy.ts` matches only `/join` and redirects when the `echo_session` cookie is missing. The page still verifies the session. `next` is limited to `/join` with an optional code (`src/app/safe-next-path.ts`), so it can't redirect off Echo.
- **Consequences:** A stale or invalid cookie passes the proxy, then the page redirects to sign-in without `next`, and the code is lost.

### The status banner is for operators, not students

- **Context:** The banner names missing keys, storage problems and an unset session secret. A student can't act on "GEMINI_API_KEY not set".
- **Decision:** It shows on sign-in and every teacher screen, not in the student layout. Student features still say "key not set" where they fail.
- **Consequences:** Whoever runs Echo sees configuration problems on the first screen; students see only messages they can act on.

### No subject filter

- **Context:** The student lecture list filtered by subject because it mixed every joined class. A class is one subject, and lists are now per class.
- **Decision:** The filter is gone; the class switcher does that job.
- **Consequences:** Less UI on the phone list. `classes.subject` stays as the class's label in cards and the switcher.

## Providers

### Deepgram Nova-3 `multi` for speech-to-text

- **Context:** The product brief named a different speech-to-text provider. Echo needs a server-side API for pre-recorded audio (30 s lecture chunks and short questions) that handles English code-mixed with Indian languages, accepts domain terms, and returns word timings.
- **Decision:** Deepgram's pre-recorded endpoint with `model=nova-3`, `language=multi` and `smart_format`, plus `language_hint` and `keyterm` (the class glossary). `adapters/deepgram.ts`.
- **Consequences:** Deepgram rejects some hint or key-term combinations with a 400, so the adapter retries once without them. Model and language stay configurable through `DEEPGRAM_MODEL` and `DEEPGRAM_LANGUAGE`.

### Gemini instead of OpenAI

- **Context:** There was no OpenAI key. Gemini has a free tier with both a chat model and an embeddings model. On 2026-11-27 `gemini-3.8-flash` returned 503 on every try and `gemini-3.6-flash` sometimes took 60 s.
- **Decision:** Gemini for answers, glossaries and embeddings, with `gemini-3.5-flash-lite` as the default chat model (about 1 s when warm) at thinking level `low`. 429 and 503 are retried twice with jittered backoff.
- **Consequences:** Free-tier rate limits apply per Google project, and free-tier content may be used by Google to improve its products, so a real pilot needs the paid tier. Every completion sets `maxOutputTokens`, because thinking tokens count towards it.

### One embedding request per text, with query and document prefixes

- **Context:** Gemini Embedding 2 merges a multi-input request into one vector. Retrieval quality depends on embedding questions and lecture text asymmetrically.
- **Decision:** `adapters/gemini.ts` sends each text in its own request, at most 4 at a time, with 1536 dimensions and the prefix for its `EmbeddingPurpose`.
- **Consequences:** A long lecture costs one request per segment, which is why segments are embedded as they upload.

## Retrieval and prompts

### Exact retrieval in a materialized CTE

- **Context:** `segments.embedding` has an HNSW cosine index, but a filtered HNSW scan can return fewer rows than asked for.
- **Decision:** `questions/lecture-retrieval.ts` ranks every embedded segment of the lecture exactly, inside a `materialized` CTE that keeps the planner off the index.
- **Consequences:** Results are complete and deterministic. Cost grows with a lecture's segments, which is a few hundred at most.

### Prompt input as JSON, with the question treated as data

- **Context:** A student's question goes into the prompt verbatim and could contain instructions.
- **Decision:** The user message is one JSON object (lecture title, labelled lines, the line asked about, the question). The instructions say everything inside it is data. The glossary prompt treats the transcript the same way.
- **Consequences:** Prompt injection through a question is harder, and the prompt is easy to test (`line-prompt.test.ts`).

## Recording and storage

### 30-second stop-and-restart chunks

- **Context:** `MediaRecorder` timeslices produce fragments that aren't playable or transcribable on their own, and a whole lecture in one upload is lost if anything fails.
- **Decision:** `src/app/teach/[classId]/record/chunked-recorder.ts` stops and restarts the recorder every `RECORDING_CHUNK_MS` (30 s). Each chunk is a complete file at 64 kbps, stored as one segment at its start time.
- **Consequences:** A word can be split across two chunks. Browsers throttle timers in background tabs, so a chunk recorded while hidden can run longer, and some phones suspend recording; the teacher should keep the record screen open.

### Embed at upload; publish fills gaps

- **Context:** Embedding a whole lecture at publish time could pass the 60 s function limit.
- **Decision:** `lectures/upload-segment.ts` embeds each segment after transcribing it. `lectures/publish-lecture.ts` embeds only segments with text and no embedding, also when republishing.
- **Consequences:** Publishing is usually instant. A segment whose transcription failed is transcribed again only if the same chunk is uploaded again.

### Migrations over the unpooled connection

- **Context:** Neon's pooled `DATABASE_URL` goes through PgBouncer, which Neon advises against for migrations.
- **Decision:** `scripts/migrate.ts` and `drizzle.config.ts` use `DATABASE_URL_UNPOOLED` when set and fall back to `DATABASE_URL`.
- **Consequences:** Vercel migrates before every build, so a failing migration fails the deploy. Docker migrates on every start and starts the app even if migration fails.

### Next 16.4 strips `Content-Length` on audio responses

- **Context:** Next 16.4 drops `Content-Length` from route-handler responses and sends them chunked.
- **Decision:** `/api/audio` still sets `Content-Length`, `Accept-Ranges` and, for ranges, 206 with `Content-Range`.
- **Consequences:** Range responses stay correct. The player downloads whole chunks anyway, so it doesn't depend on ranges.

## Platform

### Dates in Asia/Kolkata

- **Context:** Servers run in UTC, and a class at 00:30 in India would otherwise show the previous day.
- **Decision:** `src/app/_shared/format.ts` formats every displayed date in Asia/Kolkata.
- **Consequences:** Echo is India-only in its date display, including the This week / Last week groups.

### `cacheComponents` off

- **Context:** Cache Components forces a Suspense boundary around every session read and fails the build otherwise.
- **Decision:** Leave it off; pages read data at request time.
- **Consequences:** Every data page renders dynamically. Revisit when Next makes it the default.

### Sessions without passwords, and a session secret on a Docker volume

- **Context:** Sign-in is a name and a role, and every sign-in creates a new user. With no `SESSION_SECRET`, each restart signed everyone out.
- **Decision:** When `SESSION_SECRET` is unset, `docker-entrypoint.sh` generates one onto the `secrets` volume, so the clean clone still needs no `.env`. Sign out asks for confirmation and says what is lost.
- **Consequences:** Sessions survive restarts; `docker compose down -v` resets them. A user who signs out loses their classes. Real accounts are out of scope for the hackathon.

### Rate limits that fail open

- **Context:** Speech-to-text and model calls spend shared quota, but a rate limiter must not become a second way for the app to go down.
- **Decision:** `http/rate-limit.ts` keeps fixed-window counters in `rate_limits`: 30 questions and 30 transcriptions per student per minute, 20 segment uploads per teacher and lecture per minute, 10 publishes per teacher per hour. Any database error lets the request through.
- **Consequences:** No extra infrastructure. Limits are approximate at window edges.

## Glossary

### Glossary built after publish

- **Context:** Speech-to-text mishears subject terms ("lee chat liar" for Le Chatelier). Teachers shouldn't type a glossary.
- **Decision:** After a publish succeeds, `after()` asks Gemini for at most 30 subject terms from the transcript (`glossary/extract-glossary.ts`). Terms are stored once per class, case-insensitively; a term another lecture already taught stays with that lecture.
- **Consequences:** Publishing never waits for or fails on the glossary. Only published lectures' terms are used. With no UI, a failed build is retried only by publishing the lecture again.

### An in-house Indian-English phonetic matcher

- **Context:** Soundex and Metaphone model American English and don't fit Indian pronunciation. No database extension or dependency was wanted.
- **Decision:** `glossary/match-glossary.ts` compares runs of heard words with each term: a simplified consonant key (aspirates folded, soft `c` as `s`, `v`/`w` merged, vowels dropped after the first letter), scored 0.6 × key similarity + 0.4 × letter similarity, accepted at 0.82 when one word was split into several and at 0.88 for word-for-word swaps. Stopword-only runs, short keys and Indic-script words are skipped.
- **Consequences:** Words that differ only in vowels share a key, so a real word can occasionally be replaced. Devanagari input is never matched. The thresholds need calibration on real student audio. The student sees the corrected text and can edit it.

## Teach-back

### Deleting a practice question deletes its tries

- **Context:** Tries sit beside the lecture, not the question, so deleting the question could keep them.
- **Decision:** `DELETE /api/lectures/[lectureId]/practice` deletes the tries in the same transaction; editing with `PUT` keeps them.
- **Consequences:** A new question starts at "0 tried" and never reveals its answer beside a try at a different question. Fixing a typo doesn't wipe students' work.

## Superseded

Decisions for features the rebuild removed, kept as one line each so older commits still make sense.

| Decision | Superseded by |
| --- | --- |
| Answers cite segments (`S1`–`S4`) or teacher corrections (`T1`–`T2`) | Answers cite a line id |
| Teacher corrections matched by question-to-question embedding | Removed features (Edit answer) |
| A cross-lecture "builds on" candidate | Retrieval limited to the current lecture |
| History keeps the root question and the latest turns | Removed features (follow-ups) |
| A 2-second voice-start timeout for the no-voice fallback | Removed features (spoken answers) |
| One open yes/no prompt at a time, answered by voice or tap | Removed features (voice yes/no) |
| Doubt Wall anonymity and "Me too" rules | One write path for the doubt lifecycle; Anonymity: teachers see counts only |
| Insights count root questions in 5-minute buckets | Asks per line and the stuck-by-minute chart ([ARCHITECTURE.md](ARCHITECTURE.md#where-students-got-stuck)) |
| FAQ drafts weighted by "Me too" | Removed features (FAQs) |
| Offline question queue in memory | The offline safety net for recordings stays |
| Home language as a speech-to-text hint | Preferences on the account |
| Student routes across classes (`/lectures`, `/doubts`) and the subject filter | The class lives in the URL, not a cookie; No subject filter |

## Not built

| Gap | What exists instead |
| --- | --- |
| Service worker and background sync | Recorded chunks wait in IndexedDB and resend on the next visit to the record screen. |
| Transliteration matching | The glossary matcher compares Latin-script words only. |
| A glossary editing UI | The glossary is built automatically and used only for speech-to-text. |
| Logging failed asks | Questions that fail on a missing key or provider error are not stored, so they never reach the stuck chart. |
| Line-level retrieval | Retrieval ranks 30 s segments and hands the model their lines; the model picks the line. |
