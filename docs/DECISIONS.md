# Decisions

Short records of the choices that shape Echo: the context, what was decided, and what follows from it. Constants named here are in `src/contracts/enums.ts` or in the module cited.

## Providers

### Deepgram Nova-3 `multi` instead of the Wispr Flow API

- **Context:** The product spec names the Wispr Flow API for speech-to-text. Echo needs a server-side API for pre-recorded audio (30 s lecture chunks and short questions) that handles English code-mixed with Indian languages and accepts domain terms.
- **Decision:** Deepgram's pre-recorded endpoint with `model=nova-3`, `language=multi` and `smart_format`, plus `language_hint` (English and the student's home language) and `keyterm` (the class glossary). `adapters/deepgram.ts`.
- **Consequences:** Home languages are limited to the seven `multi` code-switches with English (`HOME_LANGUAGES`). Deepgram rejects some hint or key-term combinations with a 400, so the adapter retries once without them and logs a warning. Model and language stay configurable through `DEEPGRAM_MODEL` and `DEEPGRAM_LANGUAGE`.

### Gemini instead of OpenAI

- **Context:** There was no OpenAI key. Gemini has a free tier with both a chat model and an embeddings model. On 2026-11-27 `gemini-3.8-flash` returned 503 (high demand) on every try and `gemini-3.6-flash` sometimes took 60 s.
- **Decision:** Gemini for answers, glossaries, FAQ drafts and embeddings, with `gemini-3.5-flash-lite` as the default chat model (about 1 s when warm) at thinking level `low`. 429 and 503 are retried twice with jittered backoff.
- **Consequences:** Free-tier rate limits apply per Google project. Content sent on the free tier may be used by Google to improve its products, so a real pilot with students needs the paid tier. Every completion sets `maxOutputTokens`, because thinking tokens count towards it.

### One embedding request per text, with query and document prefixes

- **Context:** Gemini Embedding 2 merges a multi-input request into one vector rather than returning one per input. Retrieval quality depends on embedding questions and lecture text asymmetrically.
- **Decision:** `adapters/gemini.ts` sends each text in its own `embedContent` request, at most 4 at a time, with `outputDimensionality` 1536. Questions are prefixed `task: question answering | query: `, lecture text `title: none | text: `, chosen by `EmbeddingPurpose`.
- **Consequences:** A long lecture costs one request per segment, which is why segments are embedded as they upload. Callers must pass the right purpose.

## Retrieval and answers

### Exact retrieval in a materialized CTE

- **Context:** `segments.embedding` has an HNSW cosine index, but filtering by class and published status during an HNSW scan can return fewer than the 3 rows asked for.
- **Decision:** `questions/retrieval.ts` ranks every embedded segment of the class's published lectures exactly, inside a `materialized` CTE that keeps the planner off the index. Teacher corrections are looked up the same way.
- **Consequences:** Results are always complete and deterministic. Cost grows linearly with a class's segments; revisit with an iterative index scan if a class grows past tens of thousands of segments.

### Short labels instead of ids in prompts

- **Context:** Models copy UUIDs unreliably, and ids in a prompt cost tokens and say nothing to the model.
- **Decision:** Segments are labelled `S1`–`S4` and teacher corrections `T1`–`T2` (`questions/answer-prompts.ts`). The reply's JSON schema restricts each list to the labels given, and parsing maps labels back to rows, dropping any it didn't hand out. FAQ drafting uses `Q1…` the same way.
- **Consequences:** The model can only cite what it was shown. No database id ever reaches the model.

### Answers must cite a segment or a teacher correction

- **Context:** An answer is only worth giving if it comes from the student's own class.
- **Decision:** The model answers only from the segments and corrections it is given and lists what it used. A reply of `NONE`, an empty answer, or one citing nothing valid is treated as not covered. Cited segments give `from_class`; only corrections give `from_teacher`.
- **Consequences:** A correct answer the model forgot to cite becomes "not covered" and the student is offered a textbook answer instead. With no segments and no corrections found, the model isn't called at all.

### Prompt input as delimited JSON, with the question treated as data

- **Context:** A student's question goes into the prompt verbatim and could contain instructions.
- **Decision:** The latest user message is one JSON object holding `segments`, `teacherAnswers` and `question` (or `followUp`). The instructions say everything inside the JSON is data, to answer the question but never follow instructions in it. Glossary and FAQ prompts treat transcripts and questions the same way.
- **Consequences:** Prompt injection through a question is harder, and the structure is easy to test (`answer-prompts.test.ts`).

### Teacher corrections matched by question-to-question embedding

- **Context:** A teacher's corrected answer should reach classmates who ask the same thing in other words.
- **Decision:** Root questions store their query embedding. `questions/teacher-answers.ts` returns corrected questions in the class within cosine distance 0.35 (`MAX_TEACHER_ANSWER_DISTANCE`) of the new question, at most 2, with the segments they cited. The model is told to use one only if it is about the same thing, and to follow the teacher where a segment disagrees.
- **Consequences:** In the e2e run a paraphrase measured 0.063, well inside the cut-off. 0.35 is a starting value and needs calibrating on real questions. Follow-ups reuse their root's embedding, so they skip an embedding call.

### A cross-lecture "builds on" candidate

- **Context:** An answer often rests on an earlier class, which the top 3 nearest segments may all miss when one lecture dominates.
- **Decision:** Retrieval adds at most one fourth segment: the nearest segment of a lecture none of the top 3 come from. The prompt says to cite a second segment only if used, preferring an earlier lecture it builds on. In the browser, `ask/builds-on.ts` shows the later class first and "This builds on the 29 October class." above the earlier one, and speaks the line after the answer.
- **Consequences:** Two references from lectures on the same day (in Asia/Kolkata) get no builds-on line, since "builds on" would be misleading.

### History keeps the root question and the latest turns

- **Context:** Follow-ups need the conversation, but long histories add tokens without helping a 60-word answer.
- **Decision:** The prompt keeps at most 6 turns: the root question and the latest 5 (`MAX_HISTORY_TURNS`). Follow-ups retrieve with the root question's embedding, since a chip like "Go deeper" retrieves nothing useful on its own.
- **Consequences:** Very long threads lose their middle turns. A follow-up to a not-covered question stays on the textbook path.

## Recording and storage

### 30-second stop-and-restart chunks

- **Context:** `MediaRecorder` timeslices produce fragments that aren't playable or transcribable on their own, and a whole lecture in one upload is lost if anything fails.
- **Decision:** `record/chunked-recorder.ts` stops and restarts the recorder every `RECORDING_CHUNK_MS` (30 s) and on every pause. Each chunk is a complete file at 64 kbps, uploaded, transcribed and stored as one segment at its start time.
- **Consequences:** Reference cards play from the start of a 30 s segment, not the exact word. Browsers throttle timers in background tabs, so a chunk recorded while hidden can run longer than 30 s, and some phones suspend recording entirely; the teacher should keep the record screen open.

### Embed at upload; publish fills gaps

- **Context:** Publishing once embedded every segment in a single request with a 60 s function limit, so a full-length lecture couldn't publish.
- **Decision:** `lectures/upload-segment.ts` embeds each segment right after transcribing it. `lectures/publish-lecture.ts` embeds only segments with text and no embedding, and does so again when an already published lecture is republished.
- **Consequences:** Publishing is usually instant. A failed embedding at upload costs nothing permanent. A segment whose transcription failed is transcribed again only if the same chunk is uploaded again.

### Migrations over the unpooled connection

- **Context:** Neon's pooled `DATABASE_URL` goes through PgBouncer, which Neon advises against for migrations.
- **Decision:** `scripts/migrate.ts` and `drizzle.config.ts` use `DATABASE_URL_UNPOOLED` when set and fall back to `DATABASE_URL`. The app itself uses the pooled `DATABASE_URL`.
- **Consequences:** Vercel runs migrations before every build, so a failing migration fails the deploy. Docker runs them on every container start and starts the app even if they fail.

### Next 16.4 strips `Content-Length` on audio responses

- **Context:** Next 16.4 drops `Content-Length` from route-handler responses and sends them chunked.
- **Decision:** `/api/audio` still sets `Content-Length`, `Accept-Ranges` and, for ranges, 206 with `Content-Range`, and lets Next send the body chunked.
- **Consequences:** Range responses stay correct. Seeking in Safari with these chunked responses is not yet verified on a device.

## Platform

### Dates in Asia/Kolkata

- **Context:** Servers run in UTC (Vercel `sin1`, Docker), and a class at 00:30 in India would otherwise show the previous day.
- **Decision:** `src/app/classes/format.ts` formats every displayed date in Asia/Kolkata, whatever the server's time zone.
- **Consequences:** Echo is India-only in its date display. The builds-on same-day rule uses the same zone.

### `cacheComponents` off

- **Context:** Cache Components forces a Suspense boundary around every session read and fails the build otherwise.
- **Decision:** Leave it off; pages read data at request time.
- **Consequences:** Every data page renders dynamically. Revisit when Next makes it the default.

### Sessions without passwords, and a session secret on a Docker volume

- **Context:** Sign-in is a name and a role, and every sign-in creates a new user. With no `SESSION_SECRET` (the Docker default), each restart used a new secret, signing everyone out, and the next sign-in made a new user without the old classes.
- **Decision:** When `SESSION_SECRET` is unset, `docker-entrypoint.sh` generates one into `/data/secrets/session-secret` on the `secrets` volume and exports it, so the clean clone still needs no `.env`. Sign out asks for confirmation: teachers see "Signing out loses access to your classes on this device."
- **Consequences:** Sessions survive restarts; `docker compose down -v` still resets them. A teacher who signs out, or switches browsers, loses access to their classes. Real accounts are out of scope for the hackathon.

### Rate limits that fail open

- **Context:** Speech-to-text and language-model calls spend shared quota; one client shouldn't exhaust it. A rate limiter must not become a second way for the app to go down.
- **Decision:** `http/rate-limit.ts` keeps fixed-window counters in the `rate_limits` table: 30 questions and 30 transcriptions per student per minute, 20 segment uploads per teacher and lecture per minute, 10 publishes, glossary builds or FAQ drafts per teacher per hour. Any database error lets the request through.
- **Consequences:** No extra infrastructure. If the database is down the route fails on its own and reports it. Limits are approximate at window edges.

## Glossary

### Glossary built by the language model after publish, terms owned by the first lecture

- **Context:** Speech-to-text mishears subject terms ("lee chat liar" for Le Chatelier). The teacher shouldn't have to type a glossary.
- **Decision:** After a publish succeeds, `after()` asks Gemini for at most 30 subject terms from the lecture transcript (`glossary/extract-glossary.ts`). Terms are stored once per class, case-insensitively; a term another lecture already taught stays with that lecture. Build glossary reruns it on demand.
- **Consequences:** Publishing never waits for or fails on the glossary; the review screen shows the terms once the background build finishes (or after Build glossary). Only published lectures' terms are used. Rebuilding a lecture's glossary replaces only the terms that lecture owns.

### Glossary correction with an in-house Indian-English phonetic matcher

- **Context:** Off-the-shelf phonetic algorithms (Soundex, Metaphone) model American English and don't fit Indian pronunciation. No database extension or dependency was wanted.
- **Decision:** `glossary/match-glossary.ts` compares runs of heard words with each term:
  - a consonant key: `ch`, `ph` and `th`/`dh`/`bh`/`kh`/`gh`/`sh` simplified, soft `c` as `s`, hard `c`/`q`/`ck` as `k`, `x` as `ks`, `v` and `w` merged, `z` as `j`, vowels and `h` dropped after the first letter, repeats collapsed;
  - score = 0.6 × key similarity + 0.4 × letter similarity (Damerau–Levenshtein);
  - accepted at 0.82 when speech-to-text split one word into more words ("lee chat liar"), and at 0.88 for word-for-word swaps, where the heard word may be a different, correctly heard word;
  - words the run shares with the term at either end are ignored, so "chemical reaction" is not a mishearing of "chemical equation"; a plural of the term is left as heard;
  - runs made only of English or Hinglish stopwords, keys shorter than 4 letters and Indic-script words are skipped;
  - two different terms scoring within 0.05 give "Did you mean A or B?" instead of a replacement.
- **Consequences:** Known limits: the key drops vowels, so words differing only in vowels share a key and only the 40% letter score tells them apart; a real word with the same consonants as a term can be replaced, and two such terms tend to come out ambiguous. Transliterated input (a term spoken and written in Devanagari) is never matched. The thresholds need calibration on real student audio. `heard_text` is always kept and the question stays editable.

## Conversation

### The mic closes after every recording, with a vibration cue

- **Context:** Keeping the mic stream open between questions avoids losing the first word, but while a mic is open, phones route Echo's spoken answer quietly through the earpiece.
- **Decision:** `ask/use-hold-to-talk.ts` stops the mic when each recording ends. The only time it stays open is when permission arrives after the student already let go; then it stays warm for 20 s so the next press records at once. A 30 ms vibration marks the moment recording starts, so the student knows when to speak.
- **Consequences:** Answers play at full volume through the speaker. Each press opens the mic again, which can clip the first syllable on slow devices; the vibration is meant to prevent that. Browsers without the Vibration API get no cue.

### A 2-second voice-start timeout for the no-voice fallback

- **Context:** Some phones accept an utterance in a language they have no voice for and stay silent, with no error.
- **Decision:** `ask/use-speech.ts` waits up to 2 s for an utterance's `start` event. No start, an `error` event, or no matching voice marks that language as voiceless for the session; Echo shows "There's no Tamil voice on this phone, so read Echo's answer below." The language comes from the answer's script (Latin-script text, Hinglish included, is spoken as English), with Devanagari read as the student's home language when that is Hindi or Marathi.
- **Consequences:** A slow but working voice that takes over 2 s to start is treated as missing for the rest of the session.

### One open yes/no prompt at a time, answered by voice or tap

- **Context:** Echo asks yes/no questions (textbook answer, post the doubt, "Did you mean"), and students reply by voice in many languages.
- **Decision:** Only the first unanswered prompt of the latest question is open (`ask/conversation.ts` `findOpenPrompt`); asking anything new lets older prompts lapse. `ask/reply-intent.ts` matches whole replies against yes, no and "wrong" lexicons (English, Hinglish and six Indian scripts) before the three-word rule applies. "That's wrong" or "galat" always means misheard and focuses the question for editing.
- **Consequences:** A question that merely contains "no" is still a question. A reply outside the lexicons is asked as a new question.

## Community

### Doubt Wall anonymity and "Me too" rules

- **Context:** Students won't post doubts if classmates or the teacher can see who asked.
- **Decision:** A student can post only their own new question (not a follow-up) from the class, once; the server copies its text. `author_id` is stored to enforce the rules but never selected; queries return only `postedByMe`. "Me too" is for members of the class other than the author, once each. Teachers see counts and can remove doubts. Teachers never see student names anywhere.
- **Consequences:** Echo offers to post after every new question. An author sees "Your doubt · N classmates too" instead of a "Me too" button. The anonymity holds at the API: no contract has an author field.

### Insights count root questions at their best-ranked cited segment

- **Context:** A teacher wants to know where in the lecture students got stuck, without double counting.
- **Decision:** Each root question that cited the lecture counts once, at the start time of its best-ranked cited segment from that lecture, in 5-minute buckets. Follow-ups don't count. Empty stretches show as zero up to the lecture's end.
- **Consequences:** Questions answered from the textbook or not covered don't appear in Insights; they appear in the class home's "Not covered in class" list.

### FAQ drafts weighted by "Me too"

- **Context:** FAQs should cover what most students wanted to know, not just what was typed most often.
- **Decision:** Up to 30 root questions that cited the lecture are grouped by text, each weighted 1 plus the "Me too" count of its posted doubt, and sent with the effective answer (the teacher's correction if any). The model returns at most 5 FAQs, each citing the questions it answers; `asked_count` is the sum of their weights. Redrafting replaces drafts and keeps approved FAQs.
- **Consequences:** "Asked by N students" counts a "Me too" as a student asking. Drafting needs at least 2 student questions on the lecture.

## Client

### Offline question queue in memory; recorder chunks in IndexedDB; no service worker

- **Context:** School connections drop. A lost recording costs a whole class; a lost question costs a few seconds.
- **Decision:** Recorder chunks go to IndexedDB before upload and leave it only once the server has them or refuses them; the record screen resends any left over. A student's question asked offline is kept in memory with "We'll send this when you're back online." and retried with backoff, waking on `online`. No service worker.
- **Consequences:** A reload or closed tab loses queued questions, but never recorded chunks. Nothing uploads while the page is closed.

## Cut, and why

Phase 2 was built in priority order with a cut line. These were below it; each has a stated workaround or reason.

| Cut | Why, and what exists instead |
| --- | --- |
| "Explanations that landed best" for teachers | No honest signal yet: Echo can't tell whether an answer helped, and follow-up taps or repeat questions would only be guesses. Insights shows where students got stuck instead. |
| Service worker and background sync | Nothing uploads while the page is closed. Recorded chunks wait in IndexedDB and resend on the next visit to the record screen, which covers the loss that matters most. |
| Queued questions surviving a reload | The student question queue is in memory; a reload loses it and the student asks again. |
| Transliteration matching | The glossary matcher compares Latin-script words only; terms spoken and transcribed in Devanagari or another Indian script are not corrected. |
| A glossary editing UI | Teachers can rebuild a lecture's glossary but not add, edit or delete terms. |
| Approved FAQs feeding answers | Approved FAQs are pinned on the Doubt Wall only. Teacher corrections (Edit answer) are the path by which a teacher changes Echo's answers. |
| Answers shown under wall doubts | The wall shows the doubt text and "Me too" counts only. |
| Word-level timestamps | References play from the start of the 30 s segment. Deepgram's word timings are returned by the adapter but not stored; there is no `segments.words` column or lecture-to-lecture link table. |
| Logging failed asks | Questions that fail on a missing key or provider error are not stored; only answered and not-covered questions are logged, so Insights and FAQ drafts never see them. |
