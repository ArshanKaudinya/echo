# Progress

Design decisions and the cut list are in [DECISIONS.md](DECISIONS.md); flows and the data model in [ARCHITECTURE.md](ARCHITECTURE.md); routes in [API.md](API.md).

## What exists

### Platform

- **Scaffolding:** Next.js 16, strict TypeScript, Tailwind v4, ESLint, Vitest, Dockerfile and compose with bundled Postgres + pgvector, migrations on container start, a session secret kept on a Docker volume when none is configured.
- **Schema:** three migrations (`drizzle/0000_init.sql`, `0001_segment_transcription.sql`, `0002_features.sql`): users, classes, memberships, lectures, segments, questions (with question embeddings and follow-up kinds), question segments, doubts, doubt votes, FAQs, glossary terms (owned by a lecture), rate limits.
- **Contracts:** zod schemas for every API shape, closed enums and the spec-visible constants (`src/contracts`).
- **Adapters:** Deepgram Nova-3 speech-to-text with language hints, key terms and a retry without them on a 400; Gemini language model (`gemini-3.5-flash-lite`) and embeddings (`gemini-embedding-2`, 1536 dimensions) with retry on 429 and 503. Each reports `key_not_set` without a key.
- **Storage:** lecture audio on S3-compatible storage, Vercel Blob (private) or local disk. `/api/audio` serves it with Range support, only to the class's teacher and, once published, its students.
- **Auth:** name-and-role sign-in with an HMAC-signed, http-only session cookie. Every class page and route checks that the user teaches or has joined the class. Sign out warns that it loses access.
- **Hardening:** a rate limit on every route that spends provider quota (fails open), `Content-Length` checks before multipart bodies are read, database errors mapped to 503 and stale sessions to 401, `maxDuration` on every provider route, `Server-Timing` on transcribe and ask.
- **Vercel:** project linked to GitHub, migrations before each build, functions and Blob store in `sin1` next to Neon.

### Teacher

- **Classes:** create a class and share its 6-character code.
- **Recording:** topic, Start class, timer, level meter, Pause/Resume, wake lock (kept while paused). 30 s self-contained chunks, each stored, transcribed with the class glossary as key terms, embedded and saved as a segment. Chunks wait in IndexedDB until uploaded; the record screen resends any left over. Uploads abort after 75 s and retry with backoff; after 4 failures "Finish without the last part(s)" ends the class. Nav and header hide while recording. "Move the phone closer" after 10 s of quiet.
- **Review and publish:** segments with time, text and audio, each deletable with its audio. Publish embeds whatever upload couldn't; without an embeddings key the lecture stays a draft and says so.
- **Glossary:** built by Gemini after publish, shown as "Terms Echo listens for", rebuildable with Build glossary.
- **Insights:** doubts per 5-minute stretch, with a tappable bar chart filtering Echo's answers to that stretch.
- **FAQs:** Draft FAQs (up to 5, weighted by "Me too"), Edit, Delete, Approve to pin on the Doubt Wall, Redraft keeping approved ones.
- **Edit answer:** on Insights and on the class home's "Not covered in class" list; corrected answers are tagged and used for similar questions.
- **Doubt Wall:** counts and Remove.

### Student

- **Join** by code; published lectures listed on the class home.
- **Home language:** "+ Home language" picker with 7 languages or English only; sent to Deepgram as a hint.
- **Hold to talk:** vibration when recording starts, "I'm listening. Just ask your question." after 6 s of silence, no upload when no speech was heard, auto-release at 60 s or when the page is hidden. The heard text is corrected against the glossary and stays editable. Under three words: "I couldn't hear that clearly…"; after two misses a text box appears.
- **Answers:** top 3 segments plus one from another lecture, and up to 2 teacher corrections, in one model call; at most 60 words in the question's language mix; spoken with browser speech synthesis in a voice picked from the answer's script; reference cards play the lecture from that segment, starting inside the tap for iOS.
- **Badges:** "Checked by your teacher", "Your teacher's answer", "Not from class".
- **Builds on:** "This builds on the 29 October class." above the earlier lecture's card, spoken after the answer.
- **Follow-ups:** "Explain it more simply", "Give me an example", "Go deeper", reusing the root question's embedding.
- **Not covered:** "This wasn't covered in class. Shall I answer from the textbook?" with Yes/No.
- **Did you mean:** chips for ambiguous glossary matches; saying the term also counts.
- **Spoken yes/no:** one open prompt at a time; yes/no lexicons in English, Hinglish and six Indian scripts; "galat" / "that's wrong" reopens the question for editing.
- **Doubt Wall:** offered after each new question; anonymous; "Me too" for classmates; approved FAQs pinned on top.
- **Offline:** questions asked offline show "We'll send this when you're back online." and are sent when the connection returns (in memory only).
- **No voice:** "There's no Tamil voice on this phone, so read Echo's answer below." when a language has no working voice.

## Verification (2026-11-28)

- `npm run typecheck`, `npm run lint` and `npm run build` pass.
- `npm test`: 495 tests in 57 files pass with `TEST_DATABASE_URL` set; the database-backed suites skip without it.
- `npm run e2e:features` and `npm run e2e:core` passed against `next start` with the real Deepgram and Gemini keys, on a disposable Postgres:
  - **Glossary** built from the fixture lecture: "ammonia, equilibrium, Haber process, Le Chatelier's principle".
  - **Transcription** with Hindi hints: `Server-Timing` stt 509 ms, total 523 ms.
  - **Grounded answer:** `Server-Timing` embed 477 ms, retrieve 5 ms, llm 778 ms, total 1280 ms. The follow-up skipped embedding: total 675 ms.
  - **Builds on:** "This builds on the 29 October class." appeared with two references.
  - **Not covered:** a Hinglish question about something never taught came back not covered; the textbook answer was in Hinglish.
  - **Doubt Wall:** doubt posted (201); a second post and posting a follow-up returned 409; a classmate's "Me too" twice counted once; the author's own "Me too" returned 409; the author's id never appeared in the wall JSON.
  - **Insights** counted the doubt. **FAQs:** drafted ("asked by 3"), edited, approved, and shown pinned on the student's wall.
  - **Teacher correction:** used for a classmate's paraphrase ("checked by your teacher"), cosine distance 0.063.
  - Everything the runs created was deleted.
- Fresh clone of `phase-2` with no `.env`, `docker compose up --build`: both containers healthy, migrations 0000–0002 applied, the session secret generated on the `secrets` volume (health reports it as configured), and the main page returned 200. With no keys: a chunk upload saved audio as `key_not_set`, publishing worked, Insights returned an empty bucket, Draft FAQs refused with 409 (too few questions), home language saved, asking returned 503 "Embeddings key not set", transcribing returned 503 "Speech-to-text key not set", the Doubt Wall was empty, every teacher and student page returned 200 with its key notices, sessions survived `docker compose restart app`, and the server logged no errors.
- Vercel preview build of `phase-2` succeeded (preview deployments have no database variables, so they never migrate production).
- **Production** (`main` at `f5c245d`, https://echo-pi-eight.vercel.app): `/api/health` reports the database connected, Vercel Blob storage, all three adapters and the session secret configured. Migration 0002 is applied on Neon. `e2e:core` and `e2e:features` both passed against production:
  - transcribe: stt 586 ms, total 634 ms;
  - typed question: embed 373 ms, retrieve 6 ms, llm 1020 ms, total 1416 ms; follow-up total 586 ms (embedding reused);
  - "This builds on the 29 October class." appeared; the glossary was built by `after()` from the publish;
  - doubt rules, anonymity, FAQ draft ("asked by 3"), approve and pin all behaved as expected; a paraphrase used the teacher's correction at cosine distance 0.063;
  - afterwards Neon's content tables were back to their earlier counts (1 lecture, 3 questions, 2 users, no doubts, FAQs or glossary terms).

### Not yet verified (needs a phone)

- "Move the phone closer" while recording.
- IndexedDB resend after a reload, including Blob storage in IndexedDB on iOS Safari.
- Airplane mode while recording, and the "Finish without the last part(s)" path.
- Header and nav hidden while recording.
- Wake lock while paused.
- The 6 s "I'm listening" prompt.
- Speech-detector thresholds (level 0.08 held 150 ms).
- Spoken "haan" and "galat".
- Hindi and Tamil voices, or the text fallback.
- Reference playback and speech unlock on iPhone.
- Airplane mode while asking.
- The vibration cue.

## Testing with a database

DB-backed suites skip unless `TEST_DATABASE_URL` points at a migrated, disposable Postgres with pgvector, e.g.:

```
docker run -d --name echo-test-db -e POSTGRES_PASSWORD=test -p 54329:5432 pgvector/pgvector:pg17
DATABASE_URL=postgres://postgres:test@localhost:54329/postgres DATABASE_URL_UNPOOLED= npx tsx scripts/migrate.ts
TEST_DATABASE_URL=postgres://postgres:test@localhost:54329/postgres npm test
```

Never point it at Neon: the suites create and delete rows.

## Known issues

- **Phone-only checks:** everything under "Not yet verified" above.
- **Thresholds need calibration** on real classes and students: the teacher-correction cut-off (cosine distance 0.35), the glossary matcher's acceptance scores (0.82 and 0.88) and ambiguity margin (0.05), and the speech detector (0.08 for 150 ms).
- **Gemini free tier:** rate limits apply per Google project, and heavier models returned 503s or took up to 60 s on 2026-11-27. Free-tier content may be used by Google to improve its products; a real pilot needs the paid tier.
- **Safari seeking:** Next 16.4 strips `Content-Length` from route-handler responses, so audio is sent chunked. 206 + `Content-Range` is still correct, but seeking in Safari is unverified on a device.
- **Background tabs:** browsers throttle timers, so a chunk recorded while the tab is hidden can run longer than 30 s, and some phones suspend recording entirely. The teacher should keep the record screen open.
- **Untranscribed segments:** a segment whose transcription failed or had no key is transcribed again only if the same chunk is uploaded again. A lecture with no transcribed segments can still be published (the review screen warns); its segments are never retrieved.
- **Lockfile on macOS:** npm sometimes drops optional wasm packages from `package-lock.json` when installing on macOS, which breaks `npm ci` in Docker. If that happens, regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
