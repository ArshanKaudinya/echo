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
- **Consequences:** Reuses the verified embedding pipeline and keeps answers grounded in the teacher's words. A question answered in another lecture is "not in this lecture" here (see [An answer cites a line or says it isn't in the lecture](#an-answer-cites-a-line-or-says-it-isnt-in-the-lecture)); there is no textbook fallback.

### One audio element over blob chunks

- **Context:** A lecture is many 30 s files. WebM from MediaRecorder has no cues, so seeking inside a file that isn't fully loaded is unreliable.
- **Decision:** `src/app/(student)/classes/[classId]/lectures/[lectureId]/use-lecture-player.ts` plays every chunk through one `<audio>`. A lecture position maps to a chunk and offset by binary search (`timeline.ts`). Each chunk is fetched whole and played from an object URL. Nothing downloads until the student presses Play; the next chunk is prefetched only while playing, and at most 3 are kept.
- **Consequences:** Seeking is reliable once a chunk has downloaded; a seek into a new chunk waits for its whole file (about 240 KB at 64 kbps). Opening a lecture costs no audio data, so the first Play waits for one chunk. There can be a short gap at a chunk boundary on slow devices.

### Tap-to-talk through Deepgram, not Web Speech

- **Context:** The design has a mic in the ask bar. Browser speech recognition is missing on many Android browsers and can't use the class glossary.
- **Decision:** Keep the transcribe route with Deepgram and glossary key terms and corrections. The mic is tap to start, tap to stop, on the existing `src/app/_shared/use-hold-to-talk.ts` `press`/`release`. The mic closes after each recording, and a 30 ms vibration marks the start.
- **Consequences:** Works wherever `MediaRecorder` does and corrects subject terms. Costs an upload and about half a second of speech-to-text per question. The transcribed text lands in the field for the student to check.

### Classmate doubt cards show the answer, never the author

- **Superseded (2026-11-30)** by [Classmates see the shared wording, never the author's answer](#classmates-see-the-shared-wording-never-the-authors-answer): the answer was the author's private explanation and leaked to the class.
- **Context:** A classmate deciding whether to vote needs to see what Echo already answered.
- **Decision:** `ClassDoubt` carried `answer` and `citedLine`, so a classmate could also tap **Hear it from class**. It never carried the author, only `postedByMe` and `votedByMe`.
- **Consequences:** Classmates read each other's answers. The answer was joined from `questions`, so a doubt whose question is deleted showed no answer.

### Anonymity: teachers see counts only

- **Context:** Students won't admit confusion if the teacher or classmates can see who asked.
- **Decision:** No teacher-facing contract has a student field. The teacher sees "Asked N times" per line, vote counts, and "Started replay: N of M"; there is no list of who asked. `doubts.author_id` is stored to enforce rules but never selected.
- **Consequences:** A teacher can't follow up with one student. Every e2e run checks that no reply leaks a student id.

### Your own doubt is left out of Class doubts

- **Superseded (2026-11-30):** the student's own shared doubt now appears in the Class list, marked "you shared this" and without a vote button, so a student sees exactly what the class sees, including the teacher's reply. Its count includes it.
- **Context:** A student's own still-unclear question already shows under their doubts, with its status and vote count.
- **Decision:** The lecture screen filtered `postedByMe` doubts out of Class doubts and its count.
- **Consequences:** No duplicate rows, and no vote button a student can't use. The server still returned the doubt with `postedByMe`, which is what the newer list uses.

### Progress in one table

- **Context:** The lecture list shows Continue, New, Done and progress; the teacher sees how many students listened.
- **Decision:** `lecture_progress(user_id, lecture_id, position_ms, updated_at)`. A row means opened. The player saves every 10 s while playing, and by `navigator.sendBeacon` on pause or when the page is hidden. It saves a position only if audio actually played since the last save, so seeking alone never moves it (`use-progress-saver.ts`). Done is 90% played (`DONE_FRACTION`).
- **Consequences:** One table answers all four questions. A position can lag by up to 10 s if the beacon is lost. "Listened" counts members whose position is past 0, and a student who only drags the seek bar doesn't count.
- **Revised (2026-11-30)** by [Listened time is separate from the resume position](#listened-time-is-separate-from-the-resume-position): a seek while playing still moved the position, so Done and the teacher's count now use `listened_ms`.

### Preferences on the account

- **Context:** The design has an app language, an answer language and a text size, and one place to set language.
- **Decision:** `users.app_language` (`en`/`hi`), `answer_language` (`en`/`hinglish`/`hi`) and `text_size` (`S`/`M`/`L`), set through `PATCH /api/me/preferences`. `home_language` is gone: the speech-to-text hint is `hi` when the answer language is Hindi or Hinglish.
- **Consequences:** The server renders the transcript at the right size with no layout shift, and settings follow the student across devices. Students who spoke Tamil or Bengali lose that hint; Deepgram's `multi` still detects them.

### A class is one subject

- **Context:** Indian sections have one teacher per subject.
- **Decision:** `classes.subject` (nullable), set when the class is created.
- **Consequences:** A teacher who teaches two subjects to one section creates two classes. Both roles name a class the same way (see [One class label](#one-class-label)).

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
- **Decision:** Load Mukta with `latin` and `devanagari` together, preloaded: self-hosted through `next/font/local`, one file per weight cut to Google's two ranges. IBM Plex Mono is not preloaded.
- **Consequences:** English-only students download the Devanagari font files too. Hindi pages paint in the right font from the start.

### Removed features

- **Context:** The design leaves out several features Echo had, and the owner chose to delete their UI and any route nobody calls.
- **Decision:** Removed: textbook answers, spoken answers and voice yes/no, "Did you mean" chips, teacher Edit answer, FAQs, the class-wide Doubt Wall, the home-language picker, the glossary panel and Build glossary, "builds on", 5-minute Insights, deleting a segment from the review screen, and pausing a recording. Migration 0004 dropped their tables and columns. The glossary stays on the server, where it still corrects speech-to-text.
- **Consequences:** Less to explain and test. A question the lecture doesn't cover gets no answer from outside the class, only the offer to ask the class without a name.

### The offline safety net for recordings stays

- **Context:** The design shows no offline states. Losing a class recording is worse than a screen the design didn't draw.
- **Decision:** Keep the IndexedDB chunk store and the upload queue's retries with backoff; the record screen resends left-over chunks on the next visit and reports them in a toast. A student's question is not queued: offline, the ask bar says to ask again when back online.
- **Consequences:** A closed tab or dropped connection never loses recorded audio. Nothing uploads while the page is closed (no service worker).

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

- **Context:** A signed-out student opening an invite, class or lecture link must sign in and come back to it. Every page already verifies the session, so verifying it in the proxy as well would duplicate that code for no extra protection.
- **Decision:** `src/proxy.ts` matches `/join` and `/classes/:path*`. Without Better Auth's session cookie it redirects to `/?next=<path>`; with one it passes the path on in a request header, so `requireSession()` can send an expired or invalid session to sign-in with the same `next`. `next` is limited to `/join` with an optional code, `/classes/<id>` and `/classes/<id>/lectures/<id>` (`src/app/safe-next-path.ts`), so it can't redirect off Echo.
- **Consequences:** A shared lecture link lands on the lecture after sign-in, even through a stale cookie. Teachers ignore `next`, and teacher paths aren't matched.

### The status banner is for operators, not students

- **Context:** The banner names missing keys, storage problems and an unset session secret. A student can't act on "GEMINI_API_KEY not set".
- **Decision:** It shows on sign-in and every teacher screen, not in the student layout. Student features still say "key not set" where they fail.
- **Consequences:** Whoever runs Echo sees configuration problems on the first screen; students see only messages they can act on.

### No subject filter

- **Context:** The student lecture list filtered by subject because it mixed every joined class. A class is one subject, and lists are now per class.
- **Decision:** The filter is gone; the class switcher does that job.
- **Consequences:** Less UI on the phone list. `classes.subject` stays as the class's label in cards and the switcher.

## Review fixes (2026-11-29)

An external review found that grounded answers, private learning and a recording that reaches students intact broke where components meet. These decisions came with the fixes. Migrations `0005_review_fixes` and `0006_question_request_id` carry the schema changes.

### An answer cites a line or says it isn't in the lecture

- **Context:** An answer with no cited line still showed the model's text, so it read as if the teacher had said it.
- **Decision:** `citedLine === null` means not covered. `questions/ask-about-lecture.ts` then saves a fixed "not in this lecture" message in the student's answer language, never the model's text. That happens when the model names no line, names a label it wasn't given, or cites a line deleted before the save. A lecture with no lines gets it before any embedding call. If embedding or vector search fails and the student asked from a line, the answer uses only the 3 lines either side of it, with the same citation rules. The card shows the quote, its time and **Hear it from class** only for a cited line; a not-covered card offers **Replay the line I asked about** (when there is one) and **Ask my class without my name**.
- **Consequences:** A student can tell a teacher-backed answer from no answer. The model can't add outside knowledge even when it would help. The fixed messages are stored as the question's answer, so rewording them doesn't change old answers.
- **Revised (2026-11-30)** by [Abstain reasons](#abstain-reasons): the message no longer claims the lecture doesn't cover it.

### "Still unclear" stays private; sharing is a separate step

- **Context:** "Still unclear" posted an anonymous class doubt at once, so admitting confusion privately also told the class and the teacher.
- **Decision:** `still_unclear` only sets status `unclear` (`questions/question-outcome.ts`) and creates no doubt. The card then offers **Try a simpler explanation** (asks again from the same line) and **Ask my class without my name**, which opens a sheet with the wording to edit and who will see it, and calls `POST /api/questions/[questionId]/share` (`questions/share-question.ts`). Sharing works from `answered` or `unclear`, not after **Got it**. `MyQuestion.sharedWithClass` reports it.
- **Consequences:** A class doubt now takes a deliberate second step, so teachers may see fewer of them. The doubt's text is what the student wrote in the sheet and can differ from the question.

### A class doubt keeps the moment it was asked about

- **Context:** Two identical quick asks ("Explain this simply") on different lines looked the same to the teacher.
- **Decision:** `doubts.context_line_id`, copied from the question when it is shared. The teacher's checklist and **Doubts to take up in class** show the time and the start of the line, taking the context line, else the cited line (`teacher/teacher-class-doubts.ts`, `teacher/open-class-doubts.ts`).
- **Consequences:** Deleting a line sets the reference to null, and the doubt shows without a moment.

### One question per request id

- **Context:** The ask form could be sent twice while an answer loaded, and a retry after a lost reply saved a second question.
- **Decision:** The client sends a `requestId` (UUID) with each question and resends the same one on **Try again**. `questions.request_id` has a unique index on `(student_id, request_id)`. A known id returns the saved question with 200, checked before the rate limit and any provider call. The form is disabled while an answer loads. `MIN_ANSWER_LOADER_MS` is gone: an answer shows the moment it arrives, and the loader appears only after 300 ms.
- **Consequences:** Retries are safe and spend no quota. Rows from before 0006 have a null `request_id`, which the index allows.

### Rating and sharing need current membership

- **Context:** A student who had left a class could still rate their questions on it.
- **Decision:** Outcome and share go through `questions/own-question.ts` `ownQuestionInJoinedClass` (the student's own question, on a published lecture, in a class they still belong to); `findMyQuestion` inner-joins the membership.
- **Consequences:** Leaving a class makes its questions 404; rejoining restores them.

### A recorder start abandoned mid-await cleans up

- **Context:** Starting a recording awaits the microphone, then the lecture's creation. A teacher who left the screen during either await left a live microphone and a lecture stuck in `recording`.
- **Decision:** Each start attempt takes a token that unmount and stop invalidate (`use-recording-session.ts`). After each await, a stale attempt stops its tracks, closes its `AudioContext` and, if the lecture was created, ends it as a draft.
- **Consequences:** No microphone stays on after leaving. An abandoned start can leave an empty draft, which can only be discarded.

### Refused audio stays on the device until the teacher decides

- **Context:** A chunk the server refused was deleted from IndexedDB, and a 401 (expired session) counted as a refusal, so every remaining chunk was deleted. Resends had no concurrency limit.
- **Decision:** A refused chunk stays in IndexedDB; the review card offers **Retry unsent parts** or **Leave them out**. A 401 pauses the whole queue, keeps every chunk and shows a message; the recorder's uploads call `callApi` with `onSessionExpiry: "report"` so the page isn't sent to sign-in. Each queue (the live recording, and each lecture being resent) runs at most 2 uploads at a time (`MAX_CONCURRENT_UPLOADS`). The review card shows parts received, parts captioned and the missing stretches. Share is disabled while uploads are pending, sharing with gaps needs a confirmation, and sharing deletes the refused parts left on the device. **Retry captions** calls `POST /api/lectures/[lectureId]/retranscribe`.
- **Consequences:** No recorded audio is lost without the teacher choosing it. A teacher whose session ended signs in again and the kept parts upload from the record screen.

### An empty lecture can't be shared

- **Context:** A lecture with no audio could be shared.
- **Decision:** Publish refuses a lecture with no segments (409 "This lecture has no recorded audio to share."). The review card offers only **Discard** when nothing arrived. `LectureOverview.coverage` counts a lecture's parts on the server (since 0010 against the sealed count; see [Recordings are sealed with their part count](#recordings-are-sealed-with-their-part-count)).
- **Consequences:** Segments are never removed from a lecture, so the check can't go stale. The teacher's draft banner shows it too, with Retry captions, and an empty draft can't be shared.

### Each upload attempt owns its audio file

- **Context:** Two attempts at one chunk wrote the same storage key, so the `lecture_closed` clean-up of a losing attempt could delete the winner's audio.
- **Decision:** Each attempt writes `lectures/<lectureId>/<position>-<attemptId>.<ext>` (`lectures/segment-audio.ts`) and stores that key in `segments.audio_path`. An attempt that fails, loses the position or finds the lecture published deletes only its own key, through the deletion queue since 2026-11-30 ([Audio deletions go through a queue](#audio-deletions-go-through-a-queue)).
- **Consequences:** The winning segment always has its audio. Keys written before this (`lectures/<id>/0007.webm`) still play.

### Audio is served only for a live segment

- **Context:** The audio route checked only that the key's lecture was visible, so orphaned files stayed playable. `DELETE /api/segments/[segmentId]` had no UI caller and didn't check the lecture's status.
- **Decision:** `GET /api/audio/[...key]` serves a key only if a segment row of a visible lecture has that exact `audio_path` (`lectures/lectures.ts` `canPlaySegmentAudio`). The segment-delete route and `lectures/delete-segment.ts` are deleted.
- **Consequences:** Only discard deletes a lecture's audio files, besides an upload attempt deleting its own; both go through the deletion queue. The e2e harness can no longer delete a single segment; discarding a draft deletes its audio.

### One provider deadline per upload request

- **Context:** Deepgram could take 80 s (two 40 s tries), past the routes' 60 s `maxDuration`.
- **Decision:** The segment upload and retranscribe routes create one `Deadline` (`src/server/deadline.ts`, 55 s) and pass it to Deepgram and Gemini embeddings, which abort through an `AbortSignal` at the deadline or their own timeout, whichever is first. Deepgram's second try runs only with at least 10 s left; a Gemini retry only with at least 5 s left after its delay.
- **Consequences:** A slow transcription is saved as `failed` with its audio, ready for **Retry captions**. Retranscribe stops at the deadline and returns the coverage so far; the client calls it again. Since 2026-11-30 the ask and publish routes pass the same deadline ([Ask and publish run within the route deadline](#ask-and-publish-run-within-the-route-deadline-request-ids-arent-claimed-first)); the question-transcribe route still uses per-request timeouts only.

### Questions keep no embedding

- **Context:** `questions.embedding` was written on every ask and read nowhere.
- **Decision:** Stop writing it and drop the column (0005), with `questions.not_covered`. `heard_text` stays: set beside `final_text`, it shows how much students correct speech-to-text.
- **Consequences:** One fewer write per ask. Question-to-question similarity would need the column back.

### Questions by minute: raw counts beside the smoothed chart

- **Superseded (2026-11-30)** by [The teacher's lecture page is tabs, not stacked sections](#the-teachers-lecture-page-is-tabs-not-stacked-sections): the bars now show raw counts too, and the smoothing is gone.
- **Context:** The chart's screen-reader table showed the smoothed values, which aren't counts: a minute nobody asked about could read 0.35.
- **Decision:** `LectureOverview.asksByMinute` holds whole counts per minute (`teacher/stuck-by-minute.ts` `asksByMinute`); the hidden table shows them. The chart, now headed **Questions by minute**, keeps the `STUCK_SPILL` smoothing from `stuckByMinute`.
- **Consequences:** The table and the bars differ by design; the chart's note says the bars are smoothed.

### The doubts panel opens at 1280 px

- **Context:** At 1024 px three columns squeezed the transcript to 364 px.
- **Decision:** The student lecture screen's third column opens at `xl` (1280 px, a new breakpoint token). From 1024 to 1279 px it is list + transcript, with doubts in sheets. Text size (S/M/L) also sizes the answer and its quote. On phones, a first-open hint, "Tap a sentence to replay it or ask", floated over the transcript; its dismissal is kept in `localStorage`. Since 2026-11-30 the hint sits inline above the first line, and below `lg` the lecture screen is a single column ([Replay: clips stop at the line](#replay-clips-stop-at-the-line-and-the-answer-is-one-tap-back); [Flows](#flows-join-sign-in-status-banner-layout-and-labels)).
- **Consequences:** Small laptops get the sheet flow. A browser that blocks storage shows the hint on every visit until dismissed there.

### One class label

- **Context:** Seven call sites named a class seven slightly different ways.
- **Decision:** `src/app/_shared/class-label.ts` `classLabel({name, subject})` gives "Science · Class 7-B", or the name alone without a subject. Dropdown triggers truncate it; options show it in full.
- **Consequences:** Both roles see the same name everywhere it is used.

### Language can change in three places

- **Context:** A signed-out student couldn't read the sign-in page in Hindi, and changing the answer language meant leaving the lecture.
- **Decision:** The sign-in page has an English/हिंदी toggle (`?lang=`), sent as `appLanguage` with sign-in and stored as a new student's app language. The ask bar has a compact answer-language chip that saves `answerLanguage`. Settings still has both.
- **Consequences:** FRONTEND's hard rule 5 has two exceptions. A teacher's `appLanguage` isn't stored from sign-in; teachers always see English.

### An invite link names its class and asks once

- **Context:** An invite link opened the generic join form, so a student couldn't see what they were joining.
- **Decision:** `/join?code=` with a valid code shows "Join {classLabel}" and the teacher's name, with one **Join class** button (`classes/class-preview-by-code.ts`). Copy changes from the same review: the landing page says the teacher checks and shares the transcript, the phone record button says "Record", and **Show code** is **Show to class**.
- **Consequences:** A code no class has shows the join form with "No class has that code."

## Second review (2026-11-30)

A second external review found a private answer reaching classmates, practice tries outliving the question they answered, recordings that could be shared with unseen gaps, seeks counted as listening, and flow problems. It also asked for a way to close the loop once a student is stuck. These decisions came with the fixes; the owner chose to build teacher replies (text first) and Start here moments, and to let the teacher choose how a practice edit treats tries. Migration `0010_second_review` carries the schema changes.

### Classmates see the shared wording, never the author's answer

- **Context:** `listClassDoubts` joined the author's private `questions.answer` onto the shared doubt, and the classmate card showed it, so an explanation the student never chose to share reached the class.
- **Decision:** `ClassDoubt` has no `answer`. A classmate sees the shared wording, the cited line (excerpt and **Hear it from class**) and the teacher's reply; the query no longer joins `questions`. The share sheet previews exactly that and says Echo's explanation stays private. Existing shared doubts were fixed by the projection change alone. The author can **Remove from class** and the class teacher can **Hide from class**, both `DELETE /api/doubts/[doubtId]` (`doubts/remove-doubt.ts`): the row goes, its votes and reply with it, and the author's question is private again with whatever status it had.
- **Consequences:** A classmate deciding whether to vote reads only the wording and the line. Nothing records a hide, so the author can share the same question again after a teacher hides it; accepted, since sharing is anonymous and the teacher can hide it again. `doubt-privacy.db.test.ts` checks that a private marker in one student's answer appears in no other student's reply.

### Practice questions have revisions

- **Context:** Saving a practice question upserted it in place and tries were keyed on lecture and student, so after a teacher replaced the question a student saw its new answer without trying it.
- **Decision:** `practice_questions.revision` (default 1) and `practice_attempts.revision`, unique on `(lecture_id, student_id, revision)`. `PUT /practice` takes `change`: `wording` keeps the revision and its tries; `new_question` increments it. Try and rating requests carry the `revision` the student saw. Reads, the answer reveal and the teacher's counts use the current revision only. The editor asks for the choice only when someone has tried and the question text changed ("Fix the wording (keep N tries)" or "New question (students try again)").
- **Consequences:** Fixing a typo keeps students' work; a new question hides its answer until each student tries it. Tries at old revisions stay in the table, unseen. See [409 `conflict` for stale practice and unconfirmed gaps](#409-conflict-for-stale-practice-and-unconfirmed-gaps) for the stale case.

### Joining is rate-limited and codes rotate; no remove-member

- **Context:** A class code could be guessed without limit, never changed, and a student who left could rejoin with the same code.
- **Decision:** A `classJoin` rate limit, 10 tries a minute per student, right or wrong. Looking up a code on the `/join?code=` page counts against the same limit, since the page names the class a code belongs to; over the limit it asks the student to wait a minute without saying whether the code exists. `POST /api/classes/[classId]/code` gives the class a new code (teacher only), from a **New code** action with a confirmation on the class card; the old code stops working and members stay. There is no remove-member: teachers never see students, so rotating the code is the revoke tool.
- **Consequences:** A teacher can't remove one student who already joined. Walking the 36⁶ code space at 10 a minute isn't practical. Invite links with the old code stop working, and the teacher shares a new one.

### Recordings are sealed with their part count

- **Context:** The server didn't know how many parts a recording should have, so a part that never arrived, or came out zero bytes, disappeared from coverage. The draft banner shared with one tap and no confirmation.
- **Decision:** `lectures.recorded_parts`. `POST /end {recordedParts}` stores how many positions the recorder used, zero-byte parts included; the stored value only grows and never falls below the highest stored position + 1. Server coverage is `{expectedParts, receivedParts, captionedParts, silentParts, failedParts, missingPositions}` (`readLectureCoverage`). Publishing a draft with missing or failed parts needs `acceptGaps: true`; otherwise 409. The review card and the draft banner read the same server coverage and both confirm.
- **Consequences:** A gap shows the same in review, after a reload and on another device. Lectures recorded before 0010 have a null count, so their missing positions are unknown. Republishing a published lecture skips the gap check.

### Silence is derived, not stored

- **Context:** A part where speech-to-text succeeded but heard nothing was stored as `transcribed` and counted as captioned. The plan was a new `silent` transcription value.
- **Decision:** No new enum value. A segment that is `transcribed` with empty text is silent, derived in `readLectureCoverage`. Coverage shows it as "no speech", neither captioned nor failed, and it is never a gap.
- **Consequences:** No migration of existing rows, and no code path has to set a new value.

### An interrupted capture stops and saves

- **Context:** When the microphone track ended (another app took it, or the phone locked) the session kept running with nothing recorded, and a failed restart between chunks only showed "Recording hit a problem".
- **Decision:** A recorder error, a failed rotation or a track `ended` event stops the session (`chunked-recorder.ts` `Interruption`), seals it and opens the review with a note saying why. Parts that came out empty are counted in `recordedParts`, so coverage reports them missing.
- **Consequences:** The teacher learns at once and keeps what was recorded.

### Audio deletions go through a queue

- **Context:** Discard deleted storage inside the database transaction, so a storage failure kept the lecture alive and a database failure after a deletion left rows pointing at nothing. A losing upload attempt deleted its file best-effort and forgot it on failure.
- **Decision:** `storage_deletions(path pk, attempts, created_at)`. Discard deletes the rows and enqueues their paths in one transaction, then drains the queue in `after()` (batches of 25, fewest attempts first, attempts + 1 on failure). A losing upload attempt enqueues its own key the same way, and each upload drains a batch too. The audio route already refuses keys no segment points to, so queued files are unreachable. `/api/health` reports the oldest queued file's age as `storage.oldestQueuedDeletionSeconds` without affecting `ok`.
- **Consequences:** A storage outage never blocks a discard; files wait for a later drain. Nothing drains the queue if nobody discards or uploads, which health makes visible. A queue backlog alone doesn't turn the status banner on.

### Listened time is separate from the resume position

- **Context:** A seek while playing counted as heard, "Done" meant the playhead passed 90%, and the teacher's "listened" count was position > 0.
- **Decision:** `lecture_progress.listened_ms`. The saver adds only uninterrupted playback deltas, never across a seek, a pause or a jump faster than playback (`listened-time.ts`), and the server adds them capped at the lecture's length. `position_ms` is only for resuming. Done means `listened_ms ≥ 0.9 × duration`. The teacher sees "Started replay: N of M" (`listened_ms > 0`), with no percent-watched claim. Migration 0010 backfilled `listened_ms` from `position_ms`, so nobody's Done regressed.
- **Consequences:** Dragging the seek bar to the end no longer marks a lecture done. Rows from before 0010 may overstate listening by whatever was skipped. Replaying a part counts again, so listened time can reach the cap without every minute heard.

### Ask and publish run within the route deadline; request ids aren't claimed first

- **Context:** The ask and publish routes had no provider deadline, so retries could pass the 60 s function limit.
- **Decision:** Both pass `routeDeadline()` (`src/server/deadline.ts`, 55 s) to the embeddings and language-model adapters, as upload and retranscribe already did. Claiming the `requestId` before the model call was not built.
- **Consequences:** A slow answer or publish fails with a 502 the student or teacher can retry, instead of being cut off. Without a claim, two concurrent submits with one `requestId` can both spend a model call; the unique `(student_id, request_id)` index still stores one question, and the second request returns it.

### Abstain reasons

- **Context:** "This isn't in this lecture" was wrong when the answer sat in a part with no captions, and it claimed more than Echo knows.
- **Decision:** `questions.abstain_reason` (`no_match` or `captions_incomplete`), set exactly when `citedLine` is null; `captions_incomplete` when the lecture has missing or failed parts. The fixed answers say "I couldn't find this in the lecture's lines" or "Parts of this lecture have no captions yet, so I couldn't check those", in the answer language. They never say the lecture doesn't cover it. Migration 0010 marked existing uncited lecture answers `no_match`.
- **Consequences:** Old abstained answers keep their stored text, the earlier "not in this lecture" message; only their label changes.

### A simpler explanation follows up the student's own question

- **Context:** **Try a simpler explanation** asked a new question with a text prefix, which searched the whole lecture again and could cite somewhere else.
- **Decision:** `AskAboutLectureRequest.followUpOf` names the student's own question on this lecture; `questions.parent_question_id` stores it. The server keeps the parent's context line and answers only from the lines around the parent's context and cited lines, with the parent's question and answer in the prompt and a rule to explain more simply with a different example. The card shows the follow-up under its parent in one thread.
- **Consequences:** No embedding call for a follow-up. If the parent cited nothing and had no context line, the follow-up has no lines and abstains. A follow-up isn't counted as an ask anywhere (line ask counts, the lecture's ask count, questions by minute), so asking for a simpler explanation doesn't make a line look twice as confusing.

### Teachers reply in Echo

- **Context:** A shared doubt could only be ticked off as taken up in class; a student who missed that class never got an answer.
- **Decision:** `doubts.teacher_reply` and `teacher_replied_at`, set by `PUT/DELETE /api/doubts/[doubtId]/reply` (class teacher, up to 600 characters). `ClassDoubt` and `MyQuestion` carry `teacherReply {text, repliedAt}` (`MyQuestion` through its shared doubt). Classmates see "From your teacher" on the doubt; the author sees "Your teacher replied" on their own question (Mine here and My doubts), with **Hear it from class** and **Ask again**. The teacher's checklist keeps two states, **Replied in Echo** and **Discussed in class**.
- **Consequences:** Replies are text only; voice replies come later. Hiding or removing a doubt deletes the teacher's reply with it, and both confirmations say so. Accepted: keeping a reply would need it stored apart from the doubt, and a teacher who hides a doubt has decided it shouldn't be shown.

### Start here: the teacher's key moments

- **Context:** A student opening a long lecture had no way to know where to begin.
- **Decision:** `key_moments(id, lecture_id, at_ms, title null, created_at)`, at most 3 titled per lecture. The teacher taps **Mark moment** while recording (time only, untitled), then titles or deletes moments on the lecture page (any transcript line → **Make a key moment**). Students see only titled moments, as a **Start here** strip above the transcript on every width; each chip plays a clip from the moment to the next later titled moment or 60 s later, whichever is first (`keyMomentClip` in `src/contracts/moments.ts`, the one rule the teacher's Listen uses too, so the teacher previews what students hear), plus **Try this yourself** when there is practice. Routes: `POST /api/lectures/[lectureId]/moments`, `PATCH/DELETE /api/lectures/[lectureId]/moments/[momentId]`.
- **Consequences:** An untitled moment is invisible to students. The limit is checked under the lecture's row lock, so two tabs can't title a fourth.

### Replay: clips stop at the line, and the answer is one tap back

- **Context:** **Hear it from class** seeked and kept playing, and on a phone the sheet covered the transcript with no way back to the answer. Closing the sheet left a selection that reappeared as a ghost card after a resize. The first-open hint floated over the first line.
- **Decision:** Hearing a line uses `playRange(start, end)`, which pauses at the line's end and offers **Keep listening**. On a phone the sheet steps aside and **Back to answer** reopens it on the same doubt; closing the sheet (✕ or backdrop) clears the selection. Answer blocks are labelled "Echo's explanation", "From your teacher" or "From the lecture". The phone hint sits inline above the first line and a first line tap dismisses it too. The doubt sheet focuses its heading on open.
- **Consequences:** The hint can only be decided after hydration (it reads `localStorage`), so it appears in the flow after the first paint and moves the transcript down once. That one-time shift is accepted over hiding a line; it changes the "No layout shift" rule in `docs/FRONTEND.md`.

### One practice card, chosen by a media-query hook

- **Context:** The practice card was mounted twice (panel and under the transcript), each with its own state, so a breakpoint change lost the draft. The mic didn't pause playback, the answer could be sent while recording, the mic kept running after the reveal, and a late transcript replaced the draft. A phone lecture without lines had no practice.
- **Decision:** One `usePracticeState`, held by the lecture screen, and one rendered card, placed by a media-query hook after hydration (in the panel from `xl`, under the transcript below it). It reuses the ask flow's guards: listening pauses playback, send is disabled while listening or transcribing, submit and reveal stop the mic, and a transcript arriving after submit is ignored. The field is multiline, the button reads "Compare with your teacher's answer", and the rating sits right under the reveal. The card is reachable from the Start here strip and in lectures without lines.
- **Consequences:** This is the one place markup follows `matchMedia`, an exception to the rule in `docs/FRONTEND.md`. The server renders the panel placement, so below `xl` the card moves under the transcript once after hydration.

### Flows: join, sign-in, status banner, layout and labels

- **Context:** A returning member saw "Join"; joining always landed on the class list; an invite title could break at "11-B"; sign-in always opened on Sign in with no way to see the password; the banner took a lot of room; the lecture page squeezed three panes on tablets.
- **Decision:** **Join:** a member sees **Open class**. `/join?code=&next=` carries a validated class or lecture path of that class, and after joining the student lands there (a path in another class is dropped). The class name doesn't wrap mid-word. **Sign-in:** a `next` that is a `/join` link opens **Create account**, and the password field has a plain button whose label flips between "Show password" and "Hide password". **Status banner:** one line ("Needs setup: …") with a **Details** disclosure, for everyone who sees it; the sign-in page shows it only when sign-in itself can't work (the database isn't connected). **Layout:** below `lg` the student lecture page is a single column with the lecture list behind its back link, and the class page shows only its lecture list. **Labels:** the lecture panel's "Yours" tab is "Mine here", and My doubts says "Across all lectures".
- **Consequences:** A teacher who opens sign-in with a missing key no longer sees it there; the teacher screens still show it.

### The teacher's lecture page is tabs, not stacked sections

- **Context:** The page led with the chart, and stacking the checklist, practice, moments and transcript made one long column.
- **Decision:** One view at a time, per the one-thing-per-view rule: tabs **Needs a reply** (default) · **Practice** · **Key moments** · **Transcript**, kept in `?view=`. **Needs a reply** lists doubts with neither a reply nor "Discussed in class" first, each with its excerpt, **Listen** (plays the line from its segment audio), **Reply**, **Discussed in class** and **Hide**. **Questions by minute** sits in a disclosure at the top of the Transcript tab: raw bins with no smoothing, and under 3 minutes a sentence ("3 questions around 0:14") instead of bars.
- **Consequences:** The doubts students are waiting on come first. The chart is one tap away instead of first. `STUCK_SPILL` and `stuckByMinute` are gone.

### New request fields default, so older tabs keep working

- **Context:** A teacher's record screen or a student's lecture opened before a deploy keeps running the old JavaScript, which doesn't send the fields this round added.
- **Decision:** Every new request field has a default: `EndLectureRequest.recordedParts` 0 (the server then seals at the highest stored part + 1), `PublishLectureRequest.acceptGaps` false, `SaveProgressRequest.listenedDeltaMs` 0 and `AskAboutLectureRequest.followUpOf` null. Leaving one out is never a 400.
- **Consequences:** An old tab ends, publishes, saves progress and asks as before. It can't confirm gaps, so a draft with gaps gets the 409 and is shared from a reloaded page. An old tab's progress saves add no listened time until it reloads.

### 409 `conflict` for stale practice and unconfirmed gaps

- **Context:** The plan named new error codes, `practice_changed` and `recording_has_gaps`.
- **Decision:** Both are the existing 409 `conflict`, with a message that says what to do ("The teacher has changed this practice question. Reload to see the new one."; "This recording has 1 part missing… Confirm the gaps to share it anyway."). `API_ERROR_CODES` is unchanged.
- **Consequences:** Clients tell the cases apart by route and state, not by code. The practice card treats every 409 on a try as "Your teacher changed this question" and refreshes, which is also what it shows for a rating without a try, a state the card doesn't offer.

### Migration 0009 needed no fix

- **Context:** The review asked whether `0009_accounts_have_a_role` (`users.role NOT NULL`) could fail on accounts without a role.
- **Decision:** No change. Neon ran 0008 and 0009 in one deploy and had no role-less accounts; a clean clone runs both together, before any account exists. An applied migration is never edited.
- **Consequences:** A database that created role-less accounts between 0008 and 0009 would fail 0009; none exists.

### Out of scope this round

- **Context:** The review and the plan raised more than one round could build well.
- **Decision:** Not built: password reset (needs an email service), switching learners on a shared phone, the JavaScript budget trim (see [The lecture route is over its JavaScript budget, knowingly](#the-lecture-route-is-over-its-javascript-budget-knowingly)), voice teacher replies, board photos, and languages beyond English and Hindi.
- **Consequences:** These stay in [Not built](#not-built).

## Providers

### Sarvam Saaras as the speech-to-text fallback

- **Date:** 2026-11-30
- **Context:** Deepgram is Echo's speech-to-text, and the owner wants it used wherever it works. A second provider keeps lectures and spoken questions captioned when Deepgram fails or its key is missing. Sarvam's Saaras models are trained for Indian languages and code-mixed speech.
- **Decision:** `getSpeechToText` tries Deepgram Nova-3 and falls back to Sarvam (`saaras:v4`, `codemix` mode, language detected per request, word timings, the class glossary as `keyterms`) on any provider error (`adapters/speech-to-text.ts`). Either key alone is enough. `RECORDING_CHUNK_MS` went from 30 s to 25 s so the fallback can take any part: Sarvam refuses audio over 30 s. The unused per-word `confidence` and `language` were dropped from `TranscriptWord`, since Sarvam returns neither.
- **Consequences:** On the Hinglish demo lecture, Deepgram `multi` and Sarvam `codemix` both write Hindi in Devanagari and English terms in English, so glossary matching on English science terms works with either. A chunk over 30 s (a backgrounded tab's slow timer, or a lecture recorded before the change) can't fall back to Sarvam and fails visibly if Deepgram fails.

### Deepgram Nova-3 `multi` for speech-to-text

- **Status:** Still the first provider; since 2026-11-30 Sarvam is the fallback, see [Sarvam Saaras as the speech-to-text fallback](#sarvam-saaras-as-the-speech-to-text-fallback).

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

### Stop-and-restart chunks (25 s since 2026-11-30, 30 s before)

- **Context:** `MediaRecorder` timeslices produce fragments that aren't playable or transcribable on their own, and a whole lecture in one upload is lost if anything fails.
- **Decision:** `src/app/teach/[classId]/record/chunked-recorder.ts` stops and restarts the recorder every `RECORDING_CHUNK_MS`. It was 30 s; it is 25 s since Sarvam became the speech-to-text fallback, because Sarvam refuses anything over 30 s (30.3 s was refused in testing) and a 30 s timer produces chunks a little over. Each chunk is a complete file at 64 kbps, stored as one segment at its start time.
- **Consequences:** A word can be split across two chunks. Browsers throttle timers in background tabs, so a chunk recorded while hidden can run longer, and some phones suspend recording; the teacher should keep the record screen open.

### Embed at upload; publish fills gaps

- **Context:** Embedding a whole lecture at publish time could pass the 60 s function limit.
- **Decision:** `lectures/upload-segment.ts` embeds each segment after transcribing it. `lectures/publish-lecture.ts` embeds only segments with text and no embedding, also when republishing.
- **Consequences:** Publishing is usually instant. A segment whose transcription failed is transcribed again when the same chunk is uploaded again, or when the teacher taps **Retry captions** on the review card (`POST /api/lectures/[lectureId]/retranscribe`, refused for a shared lecture).

### Migrations over the unpooled connection

- **Context:** Neon's pooled `DATABASE_URL` goes through PgBouncer, which Neon advises against for migrations.
- **Decision:** `scripts/migrate.ts` and `drizzle.config.ts` use `DATABASE_URL_UNPOOLED` when set and fall back to `DATABASE_URL`.
- **Consequences:** Vercel migrates before every build, so a failing migration fails the deploy. Docker migrates on every start and exits if migration fails while a database URL is set, so compose restarts it instead of serving a mismatched schema.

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

### Accounts with Better Auth, self-hosted, in Echo's own database

- **Context:** Guest sign-in created a new account on every device, so a sign-out or a new phone lost a teacher's classes and a student's doubts. The owner asked for real accounts (2026-11-29). Neon Auth is Neon's hosted Better Auth, but its users live only on Neon, so a clean clone with `docker compose up` would have no working sign-in.
- **Decision:** Better Auth runs inside Echo with the Drizzle adapter, storing accounts in the same Postgres as everything else. Email and password is the only way in, the same locally and online. Teacher and student stay separate roles, chosen at sign-up. Google sign-in was built and then removed (2026-11-30): it needs an OAuth client and redirect URIs per environment, more setup than the owner wanted. Sessions are database rows behind a random cookie token, valid 30 days. Old guest rows are left untouched and can't be signed into. When `SESSION_SECRET` is unset, `docker-entrypoint.sh` still generates one onto the `secrets` volume.
- **Consequences:** Signing in on a new device finds the same classes and doubts. Signing out is one tap with no warning. There is no password reset yet: it needs an email service, which Echo doesn't have. A forgotten password means asking for the account to be reset by hand. Better Auth's errors use their own shape, so `/api/auth/*` calls go through `src/app/auth-api.ts`, not `callApi`.

### Local runs use local services; only the deployed app uses Neon

- **Context:** `docker compose` took `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN` from `.env`, and `.env` held Neon's URLs, so local runs read and wrote production data.
- **Decision:** `docker compose` always uses its bundled Postgres and local disk. `.env` points `npm run dev` and the scripts at that Postgres (published on `127.0.0.1:5433`). Neon's values live in Vercel for the deployed app, and in a git-ignored `.env.neon` for deliberate production runs (`npx tsx --env-file=.env.neon …`).
- **Consequences:** Nothing local can touch production by accident. Running e2e against production needs `--env-file=.env.neon` so its clean-up checks the right database.

### Sign-in limits key on the forwarded client IP

- **Context:** Better Auth limits sign-in and sign-up to 3 tries per 10 s per client IP, and takes the IP from `x-forwarded-for` (a single value only). Next doesn't expose the socket address to route handlers, and a bare `next start` only fills `x-forwarded-for` when the client didn't send one.
- **Decision:** Keep Better Auth's default. On Vercel the edge overwrites `x-forwarded-for`, so the IP is real. A self-hosted server must sit behind a proxy that overwrites the header; Echo's own `docker compose` is for local use and has none.
- **Consequences:** On a self-hosted server with no proxy, a client can choose its own sign-in bucket by sending the header, so the limit stops slowing password guessing there. Without any header, every request shares one bucket per path. The e2e harness gives each simulated person its own test-range IP (198.18.0.0/15) for this reason.

### Rate limits that fail open

- **Context:** Speech-to-text and model calls spend shared quota, but a rate limiter must not become a second way for the app to go down.
- **Decision:** `http/rate-limit.ts` keeps fixed-window counters in `rate_limits`: 30 questions and 30 transcriptions per student per minute, 20 segment uploads per teacher and lecture per minute (retranscribe counts against the same limit), 10 publishes per teacher per hour, and 10 class-join tries per student per minute. Any database error lets the request through.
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

### One practice question per lecture, answered only after a try

- **Context:** Replaying and asking show what a student heard, not whether they can use it. The owner made "Try a new example" required in the review fixes.
- **Decision:** `practice_questions` (primary key `lecture_id`) holds one teacher-written question and answer per lecture; `practice_attempts` holds one try per student, unique on `(lecture_id, student_id)` and upserted, with a `self_assessment` of `got_it`, `partly` or `not_yet`. The teacher writes it on the lecture's Overview and sees counts only ("12 tried · 8 got it · …"). The student gets a **Try a new example** card at the end of the transcript, or in the doubts panel from 1280 px, answers by text or mic (the question transcribe route), then sees the teacher's answer and rates their own; **Not yet** offers **Ask about this**. `practice/practice-attempts.ts` `toStudentPractice` is the one place the answer is shaped, and it is null until the student has tried.
- **Consequences:** The teacher's answer never reaches a student who hasn't tried. A new try replaces the earlier one and clears its rating, so the teacher's counts reflect each student's latest try only. Echo doesn't grade the answer; the student does.
- **Revised (2026-11-30)** by [Practice questions have revisions](#practice-questions-have-revisions): tries are now per revision, and the practice editor lives in the lecture page's Practice tab.

### Deleting a practice question deletes its tries

- **Context:** Tries are keyed by lecture, not by question, so deleting the question could keep them.
- **Decision:** `DELETE /api/lectures/[lectureId]/practice` deletes the tries in the same transaction; editing with `PUT` keeps them (since 2026-11-30, only for `change: "wording"`).
- **Consequences:** A new question starts at "0 tried" and never shows its answer beside a try at a different question. Fixing a typo doesn't wipe students' work.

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
| Insights count root questions in 5-minute buckets | Asks per line and the Questions by minute chart ([ARCHITECTURE.md](ARCHITECTURE.md#lecture-overview-for-the-teacher)) |
| FAQ drafts weighted by "Me too" | Removed features (FAQs) |
| Offline question queue in memory | The offline safety net for recordings stays |
| Home language as a speech-to-text hint | Preferences on the account |
| Student routes across classes (`/lectures`, `/doubts`) and the subject filter | The class lives in the URL, not a cookie; No subject filter |
| One write path for the doubt lifecycle: "Still unclear" creates the class doubt in the same transaction | "Still unclear" stays private; sharing is a separate step |
| `DELETE /api/segments/[segmentId]` stays for e2e clean-up | Audio is served only for a live segment (the route is deleted) |
| The proxy matches only `/join`, and a stale cookie loses the join code | The proxy only checks that the session cookie exists (now also `/classes`, with the path passed on) |
| Guest sign-in: a name and a role, a new account per device, no password | [Accounts with Better Auth](#accounts-with-better-auth-self-hosted-in-echos-own-database) |
| The answer loader stays up at least `MIN_ANSWER_LOADER_MS` (1 s) | One question per request id |
| Classmate doubt cards show the author's answer | Classmates see the shared wording, never the author's answer |
| Your own doubt is left out of Class doubts | Shown in the Class list, marked "you shared this" (see the entry) |
| Questions by minute bars smoothed with `STUCK_SPILL` | The teacher's lecture page is tabs, not stacked sections (raw bins) |

## Not built

| Gap | What exists instead |
| --- | --- |
| Service worker and background sync | Recorded chunks wait in IndexedDB and resend on the next visit to the record screen. |
| Transliteration matching | The glossary matcher compares Latin-script words only. |
| A glossary editing UI | The glossary is built automatically and used only for speech-to-text. |
| Logging failed asks | Questions that fail on a missing key or provider error are not stored, so they never reach the Questions by minute chart. |
| Password reset and email verification | No email service yet; see [Accounts with Better Auth](#accounts-with-better-auth-self-hosted-in-echos-own-database). |
| Removing a student from a class | Teachers never see students; **New code** stops further joins. |
| Voice teacher replies | Replies are text, up to 600 characters. |
| Claiming a `requestId` before the model call | The unique index stores one question; a concurrent duplicate can spend a second model call. |
| Learner switching on a shared phone, board photos, languages beyond English and Hindi | One account per signed-in browser; text and audio only; English, Hinglish and Hindi. |
| Line-level retrieval | Retrieval ranks 30 s segments and hands the model their lines; the model picks the line. |
