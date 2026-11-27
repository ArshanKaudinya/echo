# Progress

## What exists

- **Scaffolding**: Next.js 16, strict TypeScript, Tailwind v4, ESLint, Vitest, Dockerfile and compose with bundled Postgres + pgvector, migrations on container start.
- **Schema**: every table the spec needs, in one initial migration (`drizzle/0000_init.sql`), with an HNSW index on segment embeddings.
- **Contracts**: zod schemas for every API shape and closed enum, and the adapter interfaces (`src/contracts`).
- **Adapters**: Deepgram Nova-3 speech-to-text, Google Gemini language model (`gemini-3.5-flash-lite`) and embeddings (`gemini-embedding-2`, 1536 dimensions), each reporting `key_not_set` without a key.
- **Storage**: lecture audio on S3-compatible storage, Vercel Blob (private) or local disk.
- **Vercel**: project linked to GitHub, migrations before each build, functions and Blob store in `sin1` next to Neon.
- **Screens**: seven shells (Sign in, Create or Join class, Home, Conversation, Doubt Wall, Record, Insights) with role guards, empty states and "key not set" notices. No data queries yet.
- **Auth**: name-and-role sign-in (creates a `users` row) and sign-out, with an HMAC-signed, http-only session cookie.
- **Audio playback**: `GET /api/audio/[...key]` streams from either storage with HTTP Range support.
- **Health**: `GET /api/health` and the status banner.

## What is next: the product basics

1. Create and join a class by code.
2. Record a lecture in 30-second chunks; transcribe each with Deepgram into a segment.
3. Publish a lecture, embedding its segments.
4. Ask flow: embed the question, retrieve the top 3 segments in the class, answer citing at most 2, or say "not covered".
5. Doubt wall: anonymous doubts with "me too".
6. Teacher insights and FAQs from real doubts.
7. Glossary fuzzy-matching of what the student said against class terms.

## Verification (2026-11-27)

- `typecheck`, `lint`, `test` (84 tests) and `build` pass; every route is dynamic.
- Against Neon: migrations applied, `/api/health` reports the database connected, sign-in and sign-out work, and `npm run smoke:db` inserts a class, lecture and segment with a 1536-d embedding, finds it by cosine similarity, then deletes everything it created.
- `docker compose up --build` with the local `.env`: the container migrates and connects to Neon.
- Vercel production (https://echo-pi-eight.vercel.app): the build migrated Neon over the direct URL; `/` returns 200; `/api/health` reports Neon connected, Vercel Blob storage, session secret configured and each adapter "key not set"; sign-in, `/classes` and sign-out work. Vercel Blob read whole files, bounded and open ranges, and answered a past-the-end range with 416 against the real store.
- Fresh clone with no `.env`: `docker compose up --build` migrates the bundled Postgres; `/` returns 200, `/api/health` reports the database connected and each adapter "key not set", and both containers report healthy.

## Known issues and decisions

- Next 16.4 strips `Content-Length` from route-handler responses, so audio is sent chunked. 206 + `Content-Range` is still correct; check Safari seeking on a real device once lectures exist.
- Audio access currently needs only a session; add a class-membership check when lectures are queried.
- Migrations run over Neon's direct `DATABASE_URL_UNPOOLED` when set, as Neon recommends, and fall back to `DATABASE_URL`. The app itself uses the pooled `DATABASE_URL`.
- Deepgram's 500-token keyterm limit is not enforced in the adapter yet; the caller that adds glossaries must respect it.
- Gemini's free tier: `gemini-3.8-flash` returned 503 (high demand) on every try on 2026-11-27, and `gemini-3.6-flash` sometimes took 60 s, so the default is `gemini-3.5-flash-lite` (about 1 s when warm). Embeddings are one request per text, four at a time; free-tier rate limits apply per Google project. Free-tier content may be used by Google to improve its products; a real pilot needs the paid tier.
