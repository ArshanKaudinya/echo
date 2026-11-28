import { LectureResponse } from "../../src/contracts/lectures";
import { expect, expectStatus, runScenarios, step, withDatabase, type Run } from "./harness";

const FIRST_KILOBYTE = { range: "bytes=0-1023" };

/** A teacher discards a recorded draft with its audio; a published lecture can't be discarded. */
export async function discardDraft(run: Run): Promise<void> {
  const teacher = await run.signIn("discard teacher", "teacher");
  const created = await run.createClass(teacher, "Class 8 Physics (discard)", "Physics");

  const draft = await run.startLecture(teacher, created.id, "Friction");
  const { segment } = await run.uploadFixture(teacher, draft.id, 0);
  const ended = await teacher.call(LectureResponse, `/api/lectures/${draft.id}/end`, { method: "POST" });
  expect(ended.lecture.status === "draft", `ending left the lecture ${ended.lecture.status}`);
  const audioBefore = await teacher.request(segment.audioUrl, {
    headers: FIRST_KILOBYTE,
  });
  expect(audioBefore.status === 206, `the draft's audio should play before discarding, got ${audioBefore.status}`);
  step("teacher recorded a draft", `1 segment · audio ${segment.audioUrl} → ${audioBefore.status}`);

  expectStatus(await run.discard(teacher, draft.id), 204);
  expectStatus(await teacher.request(`/api/lectures/${draft.id}`), 404);
  const rowsLeft = await withDatabase(async (pool) => {
    const { rows } = await pool.query<{ lectures: number; segments: number }>(
      `select (select count(*)::int from lectures where id = $1) as lectures,
              (select count(*)::int from segments where lecture_id = $1) as segments`,
      [draft.id],
    );
    return rows[0];
  });
  expect(rowsLeft?.lectures === 0 && rowsLeft.segments === 0, `discarding left ${JSON.stringify(rowsLeft)}`);
  const audioAfter = expectStatus(await teacher.request(segment.audioUrl, { headers: FIRST_KILOBYTE }), 404);
  step("draft discarded (204)", `lecture GET → 404, no rows left, audio → ${audioAfter.status}`);

  const published = await run.publishFixtureLecture(teacher, created.id, "Magnetism");
  expectStatus(await run.discard(teacher, published.id), 409);
  step("a published lecture can't be discarded (409)");
}

if (process.argv[1]?.endsWith("discard-draft.ts")) void runScenarios([discardDraft]);
