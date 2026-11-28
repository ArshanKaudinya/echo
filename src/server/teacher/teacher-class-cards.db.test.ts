import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import { TeacherClassCard } from "@/contracts/teacher";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectures, memberships, users } from "@/db/schema";
import { listTeacherClassCards } from "./teacher-class-cards";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("listTeacherClassCards against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length > 0) await getDb().delete(users).where(inArray(users.id, userIds));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createUser(name: string, role: "teacher" | "student"): Promise<string> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return row!.id;
  }

  async function createClass(teacherId: string, name: string, createdAt: Date, subject: string | null = null) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb()
      .insert(classes)
      .values({ name, subject, code, teacherId, createdAt })
      .returning({ id: classes.id, code: classes.code });
    return row!;
  }

  async function createLecture(classId: string, status: LectureStatus): Promise<string> {
    const [row] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Photosynthesis", status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    return row!.id;
  }

  async function joinedStudent(classId: string, name: string): Promise<string> {
    const studentId = await createUser(name, "student");
    await getDb().insert(memberships).values({ classId, userId: studentId });
    return studentId;
  }

  async function postDoubt(classId: string, lectureId: string, authorId: string, clearedAt: Date | null = null) {
    await getDb().insert(doubts).values({ classId, lectureId, authorId, text: "Why is it green?", clearedAt });
  }

  it("lists only the teacher's classes, newest first, with zero counts for an empty class", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const otherTeacherId = await createUser("Mr Rao", "teacher");
    const older = await createClass(teacherId, "Class 7-B", new Date("2026-06-01T00:00:00Z"), "Science");
    const newer = await createClass(teacherId, "Class 8-A", new Date("2026-07-01T00:00:00Z"));
    await createClass(otherTeacherId, "Class 9-C", new Date("2026-08-01T00:00:00Z"));

    const cards = await listTeacherClassCards(teacherId);

    expect(cards.map((card) => TeacherClassCard.parse(card))).toEqual([
      { id: newer.id, name: "Class 8-A", subject: null, code: newer.code, studentCount: 0, lectureCount: 0, openDoubtCount: 0 },
      { id: older.id, name: "Class 7-B", subject: "Science", code: older.code, studentCount: 0, lectureCount: 0, openDoubtCount: 0 },
    ]);
  });

  it("counts members, every lecture, and uncleared doubts on shared lectures only", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology", new Date("2026-06-01T00:00:00Z"));
    const riya = await joinedStudent(biology.id, "Riya");
    const kabir = await joinedStudent(biology.id, "Kabir");
    await joinedStudent(biology.id, "Meera");
    const shared = await createLecture(biology.id, "published");
    const unshared = await createLecture(biology.id, "draft");
    await createLecture(biology.id, "recording");
    await postDoubt(biology.id, shared, riya);
    await postDoubt(biology.id, shared, kabir);
    await postDoubt(biology.id, shared, kabir, new Date());
    await postDoubt(biology.id, unshared, riya);

    const [card] = await listTeacherClassCards(teacherId);

    expect(card).toMatchObject({ studentCount: 3, lectureCount: 3, openDoubtCount: 2 });
  });

  it("keeps one class's counts out of another's", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology", new Date("2026-06-01T00:00:00Z"));
    const physics = await createClass(teacherId, "Physics", new Date("2026-07-01T00:00:00Z"));
    const riya = await joinedStudent(biology.id, "Riya");
    await postDoubt(biology.id, await createLecture(biology.id, "published"), riya);

    const cards = await listTeacherClassCards(teacherId);

    expect(cards).toEqual([
      expect.objectContaining({ id: physics.id, studentCount: 0, lectureCount: 0, openDoubtCount: 0 }),
      expect.objectContaining({ id: biology.id, studentCount: 1, lectureCount: 1, openDoubtCount: 1 }),
    ]);
  });

  it("never carries a student's name or id", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology", new Date("2026-06-01T00:00:00Z"));
    const riya = await joinedStudent(biology.id, "Riya Sharma");
    await postDoubt(biology.id, await createLecture(biology.id, "published"), riya);

    const serialized = JSON.stringify(await listTeacherClassCards(teacherId));

    expect(serialized).not.toContain(riya);
    expect(serialized).not.toContain("Riya Sharma");
  });
});
