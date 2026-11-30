import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export const DEMO_LECTURE_DIR = path.resolve("scripts/visual/fixtures/demo-lecture");
export const DEMO_LECTURE_MANIFEST = path.join(DEMO_LECTURE_DIR, "lecture.json");

const DemoLecturePart = z.object({ file: z.string(), durationMs: z.number().int().positive(), text: z.string() });
export type DemoLecturePart = z.infer<typeof DemoLecturePart>;

const DemoLecture = z.object({ speaker: z.string(), parts: z.array(DemoLecturePart).min(1) });

/** A recorded part of the demo lecture, placed on the lecture's timeline. */
export type DemoLectureClip = { audio: Blob; startMs: number; endMs: number };

/** The parts `render-demo-lecture.ts` wrote, back to back from 0 ms. */
export async function demoLectureClips(): Promise<DemoLectureClip[]> {
  const { parts } = DemoLecture.parse(JSON.parse(await readFile(DEMO_LECTURE_MANIFEST, "utf8")));
  let startMs = 0;
  const clips: DemoLectureClip[] = [];
  for (const part of parts) {
    const bytes = await readFile(path.join(DEMO_LECTURE_DIR, part.file));
    clips.push({ audio: new Blob([bytes], { type: "audio/mp4" }), startMs, endMs: startMs + part.durationMs });
    startMs += part.durationMs;
  }
  return clips;
}
