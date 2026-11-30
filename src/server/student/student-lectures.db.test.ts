import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus, Role } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { classes, lectureProgress, lectures, memberships, segments, users } from "@/db/schema";
import { findStudentLecture, listClassLectures, listStudentLectures } from "./student-lectures";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("student lecture reads against a real database", () => {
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

  async function createUser(name: string, role: Role): Promise<string> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    return row.id;
  }

  async function createClass(teacherId: string, name: string, subject: string | null): Promise<string> {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [row] = await getDb().insert(classes).values({ name, subject, code, teacherId }).returning({ id: classes.id });
    if (!row) throw new Error("class insert returned nothing");
    return row.id;
  }

  async function join(studentId: string, classId: string) {
    await getDb().insert(memberships).values({ classId, userId: studentId });
  }

  async function createLecture(
    classId: string,
    topic: string,
    status: LectureStatus,
    publishedAt: Date | null,
  ): Promise<string> {
    const [row] = await getDb().insert(lectures).values({ classId, topic, status, publishedAt }).returning({ id: lectures.id });
    if (!row) throw new Error("lecture insert returned nothing");
    return row.id;
  }

  async function addSegment(lectureId: string, position: number, startMs: number, endMs: number) {
    await getDb().insert(segments).values({
      lectureId,
      position,
      startMs,
      endMs,
      text: "Pressure shifts the equilibrium.",
      transcription: "transcribed",
      audioPath: `lectures/${lectureId}/${String(position).padStart(4, "0")}.webm`,
    });
  }

  it("lists published lectures of joined classes, newest first, with class, teacher, duration and progress", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const studentId = await createUser("Asha", "student");
    const chemistryId = await createClass(teacherId, "Class 10 B", "Chemistry");
    const physicsId = await createClass(teacherId, "Class 10 B Physics", null);
    await join(studentId, chemistryId);
    await join(studentId, physicsId);
    const olderId = await createLecture(chemistryId, "Le Chatelier's Principle", "published", new Date("2026-11-20T09:00:00Z"));
    const newerId = await createLecture(physicsId, "Newton's Third Law", "published", new Date("2026-11-25T09:00:00Z"));
    await addSegment(olderId, 0, 0, 30_000);
    await addSegment(olderId, 1, 30_000, 61_500);
    await getDb()
      .insert(lectureProgress)
      .values({ userId: studentId, lectureId: olderId, positionMs: 42_000, listenedMs: 30_000 });

    const listed = await listStudentLectures(studentId);

    expect(listed).toEqual([
      {
        id: newerId,
        classId: physicsId,
        title: "Newton's Third Law",
        className: "Class 10 B Physics",
        subject: null,
        teacherName: "Mrs Iyer",
        publishedAt: "2026-11-25T09:00:00.000Z",
        durationMs: 0,
        positionMs: null,
        listenedMs: 0,
      },
      {
        id: olderId,
        classId: chemistryId,
        title: "Le Chatelier's Principle",
        className: "Class 10 B",
        subject: "Chemistry",
        teacherName: "Mrs Iyer",
        publishedAt: "2026-11-20T09:00:00.000Z",
        durationMs: 61_500,
        positionMs: 42_000,
        listenedMs: 30_000,
      },
    ]);
  });

  it("lists only the given class's lectures, newest first", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const studentId = await createUser("Asha", "student");
    const chemistryId = await createClass(teacherId, "Class 10 B", "Chemistry");
    const physicsId = await createClass(teacherId, "Class 10 B Physics", null);
    await join(studentId, chemistryId);
    await join(studentId, physicsId);
    const olderId = await createLecture(chemistryId, "Le Chatelier's Principle", "published", new Date("2026-11-20T09:00:00Z"));
    const newerId = await createLecture(chemistryId, "Catalysts", "published", new Date("2026-11-24T09:00:00Z"));
    await createLecture(physicsId, "Newton's Third Law", "published", new Date("2026-11-25T09:00:00Z"));

    const listed = await listClassLectures(studentId, chemistryId);

    expect(listed.map((lecture) => lecture.id)).toEqual([newerId, olderId]);
  });

  it("lists no lectures of a class the student hasn't joined", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const outsiderId = await createUser("Ravi", "student");
    const classId = await createClass(teacherId, "Class 10 B", "Chemistry");
    await createLecture(classId, "Le Chatelier's Principle", "published", new Date("2026-11-20T09:00:00Z"));

    expect(await listClassLectures(outsiderId, classId)).toEqual([]);
  });

  it("hides draft and recording lectures", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const studentId = await createUser("Asha", "student");
    const classId = await createClass(teacherId, "Class 10 B", "Chemistry");
    await join(studentId, classId);
    const draftId = await createLecture(classId, "Draft lecture", "draft", null);
    const recordingId = await createLecture(classId, "Live lecture", "recording", null);

    expect(await listStudentLectures(studentId)).toEqual([]);
    expect(await findStudentLecture(draftId, studentId)).toBeNull();
    expect(await findStudentLecture(recordingId, studentId)).toBeNull();
  });

  it("hides lectures of classes the student hasn't joined", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const outsiderId = await createUser("Ravi", "student");
    const classId = await createClass(teacherId, "Class 10 B", "Chemistry");
    const lectureId = await createLecture(classId, "Le Chatelier's Principle", "published", new Date("2026-11-20T09:00:00Z"));

    expect(await listStudentLectures(outsiderId)).toEqual([]);
    expect(await findStudentLecture(lectureId, outsiderId)).toBeNull();
  });

  it("finds one published lecture with only the viewing student's progress", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const studentId = await createUser("Asha", "student");
    const classmateId = await createUser("Ravi", "student");
    const classId = await createClass(teacherId, "Class 10 B", "Chemistry");
    await join(studentId, classId);
    await join(classmateId, classId);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle", "published", new Date("2026-11-20T09:00:00Z"));
    await addSegment(lectureId, 0, 0, 30_000);
    await getDb()
      .insert(lectureProgress)
      .values({ userId: classmateId, lectureId, positionMs: 12_000, listenedMs: 12_000 });

    expect(await findStudentLecture(lectureId, studentId)).toEqual({
      id: lectureId,
      classId,
      title: "Le Chatelier's Principle",
      className: "Class 10 B",
      subject: "Chemistry",
      teacherName: "Mrs Iyer",
      publishedAt: "2026-11-20T09:00:00.000Z",
      durationMs: 30_000,
      positionMs: null,
      listenedMs: 0,
    });
  });
});
