import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, practiceAttempts, practiceQuestions, users } from "@/db/schema";
import { getStudentLectureView } from "@/server/student/student-lecture-view";
import { getStudentPractice } from "./practice-attempts";
import { getTeacherPracticeSummary } from "./practice-questions";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("practice read models against a real database", () => {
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

  async function lectureOf(teacherId: string, status: LectureStatus) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb()
      .insert(classes)
      .values({ name: "Chemistry", code, teacherId })
      .returning({ id: classes.id });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Equilibrium", status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    return { classId: classRow!.id, lectureId: lecture!.id };
  }

  async function joinedStudent(classId: string, name: string): Promise<string> {
    const studentId = await createUser(name, "student");
    await getDb().insert(memberships).values({ classId, userId: studentId });
    return studentId;
  }

  describe("the student's lecture view", () => {
    it("shows the question without the teacher's answer before the student has tried", async () => {
      const teacherId = await createUser("Ms Rao", "teacher");
      const { classId, lectureId } = await lectureOf(teacherId, "published");
      await getDb().insert(practiceQuestions).values({ lectureId, question: "Does pressure shift it?", answer: "Left." });
      const studentId = await joinedStudent(classId, "Asha");

      const view = await getStudentLectureView(lectureId, studentId);

      expect(view?.practice).toEqual({ revision: 1, question: "Does pressure shift it?", myAttempt: null, answer: null });
      expect(JSON.stringify(view)).not.toContain("Left.");
    });

    it("includes the student's own try and the teacher's answer once they have tried", async () => {
      const teacherId = await createUser("Ms Rao", "teacher");
      const { classId, lectureId } = await lectureOf(teacherId, "published");
      await getDb().insert(practiceQuestions).values({ lectureId, question: "Does pressure shift it?", answer: "Left." });
      const ashaId = await joinedStudent(classId, "Asha");
      const raviId = await joinedStudent(classId, "Ravi");
      await getDb()
        .insert(practiceAttempts)
        .values({ lectureId, revision: 1, studentId: ashaId, response: "To the left", selfAssessment: "got_it" });

      const ashaView = await getStudentLectureView(lectureId, ashaId);
      const raviPractice = await getStudentPractice(lectureId, raviId);

      expect(ashaView?.practice).toEqual({
        revision: 1,
        question: "Does pressure shift it?",
        myAttempt: { response: "To the left", selfAssessment: "got_it" },
        answer: "Left.",
      });
      expect(raviPractice).toEqual({ revision: 1, question: "Does pressure shift it?", myAttempt: null, answer: null });
    });

    it("has no practice when the teacher hasn't set one", async () => {
      const teacherId = await createUser("Ms Rao", "teacher");
      const { classId, lectureId } = await lectureOf(teacherId, "published");
      const studentId = await joinedStudent(classId, "Asha");

      const view = await getStudentLectureView(lectureId, studentId);

      expect(view?.practice).toBeNull();
    });
  });

  describe("the teacher's summary", () => {
    it("counts tries and ratings, with no field about any student", async () => {
      const teacherId = await createUser("Ms Rao", "teacher");
      const { classId, lectureId } = await lectureOf(teacherId, "published");
      await getDb().insert(practiceQuestions).values({ lectureId, question: "Does pressure shift it?", answer: "Left." });
      const ratings = ["got_it", "got_it", "partly", "not_yet", null] as const;
      for (const [index, selfAssessment] of ratings.entries()) {
        const studentId = await joinedStudent(classId, `Student ${index}`);
        await getDb()
          .insert(practiceAttempts)
          .values({ lectureId, revision: 1, studentId, response: `Try ${index}`, selfAssessment });
      }

      const summary = await getTeacherPracticeSummary(lectureId);

      expect(summary).toEqual({
        practice: { question: "Does pressure shift it?", answer: "Left." },
        revision: 1,
        triedCount: 5,
        gotItCount: 2,
        partlyCount: 1,
        notYetCount: 1,
      });
      expect(JSON.stringify(summary)).not.toMatch(/Try \d|Student/);
    });

    it("is empty for a lecture with no question", async () => {
      const teacherId = await createUser("Ms Rao", "teacher");
      const { lectureId } = await lectureOf(teacherId, "draft");

      expect(await getTeacherPracticeSummary(lectureId)).toEqual({
        practice: null,
        revision: null,
        triedCount: 0,
        gotItCount: 0,
        partlyCount: 0,
        notYetCount: 0,
      });
    });
  });
});
