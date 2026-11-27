# Progress

## What exists

- **Scaffolding**: Next.js 16, strict TypeScript, Tailwind v4, ESLint, Vitest, Dockerfile and compose with bundled Postgres + pgvector, migrations on container start.
- **Schema**: every table the spec needs (`drizzle/0000_init.sql`), plus each segment's transcription outcome (`0001_segment_transcription.sql`); HNSW index on segment embeddings.
- **Contracts**: zod schemas for every API shape, closed enums and the core-loop constants (`src/contracts`).
- **Adapters**: Deepgram Nova-3 speech-to-text, Google Gemini language model (`gemini-3.5-flash-lite`) and embeddings (`gemini-embedding-2`, 1536 dimensions), each reporting `key_not_set` without a key.
- **Storage**: lecture audio on S3-compatible storage, Vercel Blob (private) or local disk. `/api/audio` serves it with Range support, only to the class's teacher and, once published, its students.
- **Vercel**: project linked to GitHub, migrations before each build, functions and Blob store in `sin1` next to Neon.
- **Auth**: name-and-role sign-in and sign-out with an HMAC-signed, http-only session cookie. Every class page and route checks that the user teaches or has joined the class.

### Core loop

1. **Classes**: a teacher creates a class and sees its 6-character code; a student joins by typing it ("You've joined …" / "I couldn't find that class. Check the code with your teacher.").
2. **Record**: the teacher types a topic and taps "Start class". Timer, level meter, Pause/Resume, screen wake lock. The recorder stops and restarts every 30 s so each chunk is a complete file; each chunk uploads with retry and backoff, is stored, transcribed and saved as a segment at the chunk's start time. Without a speech-to-text key the audio is still saved and the segment shows "Transcription key not set".
3. **Publish**: "End class" waits for pending uploads and opens the review screen: segments with time, text and audio, each deletable with its audio. Publish embeds every segment with text; without an embeddings key the lecture stays a draft and says so. Students see published lectures only.
4. **Ask**: the student Home shows the greeting, published lecture cards (or "Your teacher hasn't shared a class yet.") and one hold-to-talk mic (pointer events, no long-press menu or text selection). The heard text appears in an editable bubble; under three words shows "I couldn't hear that clearly…", and after two misses a text box appears.
5. **Answer**: top 3 segments across the class's published lectures, one model call that answers only from them in at most 60 words in the question's language mix, returning the segments used (at most 2) or NONE. The answer is spoken with browser speech synthesis (voice picked by script) and shows reference cards (topic · date · time) that play the lecture from that segment onward. Pressing the mic stops speech.
6. **Not covered**: "This wasn't covered in class. Shall I answer from the textbook?" with Yes/No; Yes answers from general knowledge with a "Not from class" badge.
7. **Follow-ups**: "Explain it more simply", "Give me an example", "Go deeper" re-ask with the earlier question and answer as context.
8. **Log**: every answered question is stored with heard text, final text, answer, not-covered flag, parent question and the segments used.

Still shells: Doubt Wall, Insights, FAQs, teacher answer edits, glossary matching, cross-lecture links ("This builds on…"), the home-language button, offline question queueing, silence prompts.

## Verification (2026-11-27)

- `typecheck`, `lint`, `test` (209 tests, 26 of them against a real Postgres when `TEST_DATABASE_URL` is set) and `build` pass; every route is dynamic.
- `npm run e2e:core` against `next start` with `.env` (Neon, Deepgram, Gemini, local audio): created a class, uploaded `scripts/fixtures/lecture-chunk.m4a` as a chunk (transcribed by Deepgram), published it, joined as a student, asked "What happens to equilibrium when pressure increases?" and got an English answer citing the uploaded segment; the reference audio returned 206; the "simpler" follow-up cited the same segment; a Hinglish photosynthesis question came back `not_covered`, and Yes gave a Hinglish textbook answer; 3 questions were logged; everything it created was deleted.
- Fresh clone with no `.env`: `docker compose up --build` migrates the bundled Postgres and both containers are healthy. With no keys, a chunk upload still saves audio (`key_not_set`), the review screen shows "Transcription key not set", asking returns 503 "Embeddings key not set", transcribing returns 503 "Speech-to-text key not set", the student Home shows all three key notices, and the server logged no errors.
- Earlier: Neon `smoke:db` vector round trip, Vercel production health, and Vercel Blob range reads against the real store.

## Testing with a database

DB-backed suites skip unless `TEST_DATABASE_URL` points at a migrated, disposable Postgres with pgvector, e.g.:

```
docker run -d --name echo-test-db -e POSTGRES_PASSWORD=test -p 54329:5432 pgvector/pgvector:pg17
DATABASE_URL=postgres://postgres:test@localhost:54329/postgres DATABASE_URL_UNPOOLED= npx tsx scripts/migrate.ts
TEST_DATABASE_URL=postgres://postgres:test@localhost:54329/postgres npm test
```

Never point it at Neon: the suites create and delete rows.

## Known issues and decisions

- Answers must cite a segment: a model reply with no valid segment IDs is treated as not covered.
- Retrieval ranks every embedded segment of the class exactly (a materialized CTE keeps the planner off the HNSW index, whose filtered scans can return fewer than 3 rows). Revisit with an iterative index scan if a class grows past tens of thousands of segments.
- A lecture with no transcribed segments can still be published (the review screen warns); its segments have no embeddings and are never retrieved. Segments whose transcription failed or had no key are not re-transcribed later.
- Follow-ups retrieve with the root question's text, since a chip label alone retrieves nothing useful.
- Questions that fail (missing key, provider error) are not logged.
- Lecture dates display in Asia/Kolkata whatever the server's time zone.
- Next 16.4 strips `Content-Length` from route-handler responses, so audio is sent chunked. 206 + `Content-Range` is still correct; check Safari seeking on a real device.
- Background tabs: browsers throttle timers, so a chunk recorded while the tab is hidden can run longer than 30 s, and some phones suspend recording entirely. The teacher should keep the record screen open.
- Migrations run over Neon's direct `DATABASE_URL_UNPOOLED` when set, as Neon recommends, and fall back to `DATABASE_URL`. The app itself uses the pooled `DATABASE_URL`.
- Deepgram's 500-token keyterm limit is not enforced in the adapter yet; the caller that adds glossaries must respect it.
- Gemini's free tier: `gemini-3.8-flash` returned 503 (high demand) on every try on 2026-11-27, and `gemini-3.6-flash` sometimes took 60 s, so the default is `gemini-3.5-flash-lite` (about 1 s when warm). Embeddings are one request per text, four at a time; free-tier rate limits apply per Google project. Free-tier content may be used by Google to improve its products; a real pilot needs the paid tier.
- npm sometimes drops optional wasm packages from `package-lock.json` when installing on macOS, which breaks `npm ci` in Docker. If that happens, regenerate the lock inside `node:24-alpine` (`npm install --package-lock-only`).
