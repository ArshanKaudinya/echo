# Progress

## What exists

- **Scaffolding**: Next.js 16, strict TypeScript, Tailwind v4, ESLint, Vitest, Dockerfile and compose with bundled Postgres + pgvector, migrations on container start.
- **Schema**: every table the spec needs, in one initial migration (`drizzle/0000_init.sql`), with an HNSW index on segment embeddings.
- **Contracts**: zod schemas for every API shape and closed enum, and the adapter interfaces (`src/contracts`).
- **Adapters**: Deepgram Nova-3 speech-to-text, OpenAI language model and embeddings, each reporting `key_not_set` without a key.
- **Storage**: lecture audio on local disk, or S3-compatible storage when all five `S3_*` are set.
- **Screens**: seven screen shells.
- **Auth**: name-and-role sign-in with a signed session cookie.
- **Health**: `GET /api/health` and the status banner.

## What is next: the product basics

1. Create and join a class by code.
2. Record a lecture in 30-second chunks; transcribe each with Deepgram into a segment.
3. Publish a lecture, embedding its segments.
4. Ask flow: embed the question, retrieve the top 3 segments in the class, answer citing at most 2, or say "not covered".
5. Doubt wall: anonymous doubts with "me too".
6. Teacher insights and FAQs from real doubts.
7. Glossary fuzzy-matching of what the student said against class terms.

## Verification

Not yet recorded.
