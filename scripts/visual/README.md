# Visual comparison

Screenshots of the app next to screenshots of the Lecture Replay prototype. Run everything from the repo root.

1. **Design references** (once): `npx tsx scripts/visual/shoot-design.ts` writes `<state>@<width>.png` to `../docs/design-ref` at 375×760, 800×900 and 1280×800. Pass `--design <Lecture Replay.dc.html>` and `--out <dir>` when `../docs` is not beside the repo, e.g. in a worktree.
2. **Local database** `echo_visual` on the local docker Postgres at `localhost:54329` (the one `TEST_DATABASE_URL` uses):
   ```sh
   export VISUAL_DB=postgres://postgres:test@localhost:54329/echo_visual
   psql postgres://postgres:test@localhost:54329/postgres -c 'create database echo_visual'
   DATABASE_URL=$VISUAL_DB npx tsx scripts/migrate.ts
   ```
3. **App on port 3100**, with the real keys from `.env` but never its database:
   ```sh
   DATABASE_URL=$VISUAL_DB AUDIO_STORAGE_DIR=./data/visual-audio npx next dev -p 3100
   ```
4. **Populate** through the API (localhost only; needs the Deepgram and Gemini keys):
   `npx tsx scripts/visual/populate.ts` creates Ms. Verma, Class 7-B · Science, Aarav Sharma and Priya, and a published four-segment "Nutrition in Plants". It saves the teacher's and Aarav's cookies to `scripts/visual/.sessions.json` (gitignored). A second run resumes that class through `.sessions.json` and adds only the states that are missing (shared doubts, a private still-unclear question, a not-covered answer, a practice question with one rated try); drop and recreate `echo_visual` for a clean slate.
5. **Shoot** a screen:
   ```sh
   npx tsx scripts/visual/shoot.ts --url http://localhost:3100/classes --as student --width 375 --out /tmp/classes@375.png [--full-page] [--wait-for "main"]
   ```
   `shoot(browser, shot)` is exported for scripts that take many shots.
