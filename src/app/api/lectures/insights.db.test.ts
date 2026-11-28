import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LectureInsightsResponse } from "@/contracts/insights";
import { ListReviewedQuestionsResponse } from "@/contracts/questions";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, questionSegments, questions, segments, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { GET as getInsights } from "./[lectureId]/insights/route";
import { GET as getReviewedQuestions } from "./[lectureId]/questions/route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const MINUTE_MS = 60_000;

describe.skipIf(!testDatabaseUrl)("lecture insights API against a real database", () => {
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

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    return { userId: row.id, name, role };
  }

  function actAs(user: SessionUser) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  async function createClassWithStudent(teacher: SessionUser, student: SessionUser): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    if (!row) throw new Error("class insert returned nothing");
    await getDb().insert(memberships).values({ classId: row.id, userId: student.userId });
    return row.id;
  }

  /** A published lecture with one 30 s segment starting at each given minute. */
  async function publishLecture(classId: string, topic: string, segmentMinutes: number[]) {
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic, status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    if (!lecture) throw new Error("lecture insert returned nothing");
    const rows = await getDb()
      .insert(segments)
      .values(
        segmentMinutes.map((minute, position) => ({
          lectureId: lecture.id,
          position,
          startMs: minute * MINUTE_MS,
          endMs: minute * MINUTE_MS + 30_000,
          text: `Explained at minute ${minute}.`,
          transcription: "transcribed" as const,
          audioPath: `lectures/${lecture.id}/${String(position).padStart(4, "0")}.webm`,
        })),
      )
      .returning({ id: segments.id, startMs: segments.startMs });
    const segmentAt = (minute: number) => {
      const segment = rows.find((row) => row.startMs === minute * MINUTE_MS);
      if (!segment) throw new Error(`no segment at minute ${minute}`);
      return segment.id;
    };
    return { lectureId: lecture.id, segmentAt };
  }

  async function ask(
    classId: string,
    student: SessionUser,
    finalText: string,
    citedSegmentIds: string[],
    parentQuestionId: string | null = null,
  ): Promise<string> {
    const [row] = await getDb()
      .insert(questions)
      .values({
        classId,
        studentId: student.userId,
        parentQuestionId,
        followUpKind: parentQuestionId ? "simpler" : null,
        heardText: finalText,
        finalText,
        answer: citedSegmentIds.length > 0 ? "Echo's answer." : null,
        notCovered: citedSegmentIds.length === 0,
      })
      .returning({ id: questions.id });
    if (!row) throw new Error("question insert returned nothing");
    if (citedSegmentIds.length > 0) {
      await getDb()
        .insert(questionSegments)
        .values(citedSegmentIds.map((segmentId, index) => ({ questionId: row.id, segmentId, rank: index + 1 })));
    }
    return row.id;
  }

  function lectureParams(lectureId: string) {
    return { params: Promise.resolve({ lectureId }) };
  }

  async function readInsights(lectureId: string): Promise<LectureInsightsResponse> {
    const response = await getInsights(new Request("http://echo.test"), lectureParams(lectureId));
    expect(response.status).toBe(200);
    return LectureInsightsResponse.parse(await response.json());
  }

  it("counts each new question once, in the stretch of its best-ranked segment, and skips follow-ups", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const { lectureId, segmentAt } = await publishLecture(classId, "Equilibrium", [2, 12, 13]);
    const root = await ask(classId, riya, "Why does pressure shift equilibrium?", [segmentAt(12), segmentAt(2)]);
    await ask(classId, riya, "Explain it more simply", [segmentAt(12)], root);
    await ask(classId, riya, "What is Kc?", [segmentAt(13)]);
    actAs(teacher);

    const insights = await readInsights(lectureId);

    expect(insights).toEqual({
      lectureId,
      bucketMinutes: 5,
      buckets: [
        { startMs: 0, doubtCount: 0 },
        { startMs: 5 * MINUTE_MS, doubtCount: 0 },
        { startMs: 10 * MINUTE_MS, doubtCount: 2 },
      ],
      faqs: [],
    });
  });

  it("counts a question that cites two lectures in each, at its best segment in that lecture", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const earlier = await publishLecture(classId, "Equilibrium", [1, 7]);
    const later = await publishLecture(classId, "Le Chatelier", [3]);
    await ask(classId, riya, "Why does pressure shift equilibrium?", [later.segmentAt(3), earlier.segmentAt(7)]);
    actAs(teacher);

    const earlierInsights = await readInsights(earlier.lectureId);
    const laterInsights = await readInsights(later.lectureId);

    expect(earlierInsights.buckets).toEqual([
      { startMs: 0, doubtCount: 0 },
      { startMs: 5 * MINUTE_MS, doubtCount: 1 },
    ]);
    expect(laterInsights.buckets).toEqual([{ startMs: 0, doubtCount: 1 }]);
  });

  it("lists the new questions that cited the lecture, newest first, with their references", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const { lectureId, segmentAt } = await publishLecture(classId, "Equilibrium", [2, 12]);
    const other = await publishLecture(classId, "Acids", [4]);
    const first = await ask(classId, riya, "Why does pressure shift equilibrium?", [segmentAt(12), segmentAt(2)]);
    await ask(classId, riya, "Explain it more simply", [segmentAt(12)], first);
    await ask(classId, riya, "What is a pH?", [other.segmentAt(4)]);
    await ask(classId, riya, "How do plants breathe?", []);
    const second = await ask(classId, riya, "What is Kc?", [segmentAt(2)]);
    await getDb().update(questions).set({ createdAt: new Date("2026-11-01T09:00:00Z") }).where(inArray(questions.id, [first]));
    actAs(teacher);

    const response = await getReviewedQuestions(new Request("http://echo.test"), lectureParams(lectureId));
    const { questions: reviewed } = ListReviewedQuestionsResponse.parse(await response.json());

    expect(reviewed.map((question) => question.id)).toEqual([second, first]);
    expect(reviewed[1]).toMatchObject({
      finalText: "Why does pressure shift equilibrium?",
      answer: "Echo's answer.",
      notCovered: false,
      teacherAnswer: null,
      references: [
        { segmentId: segmentAt(12), lectureId, lectureTopic: "Equilibrium", startMs: 12 * MINUTE_MS },
        { segmentId: segmentAt(2), lectureId, lectureTopic: "Equilibrium", startMs: 2 * MINUTE_MS },
      ],
    });
    expect(JSON.stringify(reviewed)).not.toContain(riya.userId);
    expect(JSON.stringify(reviewed)).not.toContain("Riya");
  });

  it("shows insights and answers only to the lecture's teacher", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const riya = await createUser("Riya", "student");
    const classId = await createClassWithStudent(teacher, riya);
    const { lectureId } = await publishLecture(classId, "Equilibrium", [0]);

    actAs(await createUser("Mr Rao", "teacher"));
    const otherTeacherInsights = await getInsights(new Request("http://echo.test"), lectureParams(lectureId));
    const otherTeacherAnswers = await getReviewedQuestions(new Request("http://echo.test"), lectureParams(lectureId));
    actAs(riya);
    const studentInsights = await getInsights(new Request("http://echo.test"), lectureParams(lectureId));
    const studentAnswers = await getReviewedQuestions(new Request("http://echo.test"), lectureParams(lectureId));

    expect(otherTeacherInsights.status).toBe(404);
    expect(otherTeacherAnswers.status).toBe(404);
    expect(studentInsights.status).toBe(403);
    expect(studentAnswers.status).toBe(403);
  });
});
