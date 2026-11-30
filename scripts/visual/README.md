# Visual comparison

Screenshots of the app next to screenshots of the Lecture Replay prototype. Run everything from the repo root.

1. **Design references** (once): `npx tsx scripts/visual/shoot-design.ts` writes `<state>@<width>.png` to `../docs/design-ref` at 375×760, 800×900 and 1280×800. Pass `--design <Lecture Replay.dc.html>` and `--out <dir>` when `../docs` is not beside the repo, e.g. in a worktree.
2. **Local database** `echo_visual` on the local docker Postgres at `localhost:54329` (the one `TEST_DATABASE_URL` uses):
   ```sh
   export VISUAL_DB=postgres://postgres:test@localhost:54329/echo_visual
   psql postgres://postgres:test@localhost:54329/postgres -c 'drop database if exists echo_visual with (force)' -c 'create database echo_visual'
   DATABASE_URL=$VISUAL_DB npx tsx scripts/migrate.ts
   ```
3. **App on port 3100**, with the real keys from `.env` but never its database:
   ```sh
   DATABASE_URL=$VISUAL_DB AUDIO_STORAGE_DIR=./data/visual-audio npx next dev -p 3100
   ```
4. **Populate** through the API (localhost only; needs a speech-to-text key and the Gemini key; `E2E_BASE_URL` names another port):
   `DATABASE_URL=$VISUAL_DB npx tsx scripts/visual/populate.ts` signs in three accounts, creating them on the first run: `ms.verma@echo.local` (teacher), `aarav@echo.local` and `priya@echo.local` (students), all with the password `echo-visual-local`, so you can also sign in as them in a browser. It creates Class 7-B · Science and a published "Nutrition in Plants" from the four parts in `fixtures/demo-lecture` (a Hinglish lecture voiced by Sarvam Bulbul), and saves the three sessions' cookies to `scripts/visual/.sessions.json` (gitignored) as `teacher`, `student` and `student2`. Every run signs in again and rewrites `.sessions.json`, then adds only the states that are missing (shared doubts with votes, an understood answer, a private still-unclear question, five questions on one line so the teacher transcript shades it, a not-covered answer, a practice question with one rated try, a teacher reply, two titled key moments). Drop and recreate `echo_visual` for a clean slate.
5. **Shoot** a screen:
   ```sh
   npx tsx scripts/visual/shoot.ts --url http://localhost:3100/classes --as student --width 375 --out /tmp/classes@375.png [--full-page] [--wait-for "main"]
   ```
   `--as` is `teacher` (Ms. Verma), `student` (Aarav), `student2` (Priya) or `none` (signed out). `shoot(browser, shot)` is exported for scripts that take many shots.

## Demo lecture audio

`fixtures/demo-lecture/part-*.m4a` and `lecture.json` (each part's length and text) are rendered once by Sarvam Bulbul v4 from the text in `render-demo-lecture.ts`. To change the lecture, edit that text and run `node --env-file=.env --import tsx scripts/visual/render-demo-lecture.ts` (needs `SARVAM_API_KEY` and macOS `afconvert`); each part must stay under `RECORDING_CHUNK_MS`. Then recreate `echo_visual` and populate again, since populate keeps a lecture it already made.
