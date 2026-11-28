import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, segments, users } from "@/db/schema";
import { listAudioChunks } from "./audio-chunks";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("audio chunks against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    await getPool().end();
  });

  it("lists a lecture's segments by position with their audio URLs", async () => {
    const [teacher] = await getDb().insert(users).values({ name: "Mrs Iyer", role: "teacher" }).returning({ id: users.id });
    if (!teacher) throw new Error("user insert returned nothing");
    createdUserIds.push(teacher.id);
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "Class 10 B", code, teacherId: teacher.id })
      .returning({ id: classes.id });
    if (!klass) throw new Error("class insert returned nothing");
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass.id, topic: "Le Chatelier's Principle", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    if (!lecture) throw new Error("lecture insert returned nothing");
    const [second] = await getDb()
      .insert(segments)
      .values({
        lectureId: lecture.id,
        position: 1,
        startMs: 30_000,
        endMs: 60_000,
        text: "Then add pressure.",
        transcription: "transcribed",
        audioPath: `lectures/${lecture.id}/0001.m4a`,
      })
      .returning({ id: segments.id });
    const [first] = await getDb()
      .insert(segments)
      .values({
        lectureId: lecture.id,
        position: 0,
        startMs: 0,
        endMs: 30_000,
        text: "Start with equilibrium.",
        transcription: "transcribed",
        audioPath: `lectures/${lecture.id}/0000.webm`,
      })
      .returning({ id: segments.id });
    if (!first || !second) throw new Error("segment insert returned nothing");

    expect(await listAudioChunks(lecture.id)).toEqual([
      { segmentId: first.id, startMs: 0, endMs: 30_000, audioUrl: `/api/audio/lectures/${lecture.id}/0000.webm` },
      { segmentId: second.id, startMs: 30_000, endMs: 60_000, audioUrl: `/api/audio/lectures/${lecture.id}/0001.m4a` },
    ]);
  });
});
