import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DoubtResponse, DoubtWallResponse } from "@/contracts/doubts";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, doubtVotes, doubts, faqs, lectures, memberships, questions, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { GET as getWall, POST as postDoubt } from "../classes/[classId]/doubts/route";
import { DELETE as removeMeToo, PUT as addMeToo } from "./[doubtId]/me-too/route";
import { DELETE as removeDoubt } from "./[doubtId]/route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("Doubt Wall API against a real database", () => {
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

  async function createClassFor(teacher: SessionUser): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    if (!row) throw new Error("class insert returned nothing");
    return row.id;
  }

  async function join(classId: string, student: SessionUser) {
    await getDb().insert(memberships).values({ classId, userId: student.userId });
  }

  async function askQuestion(
    classId: string,
    student: SessionUser,
    finalText: string,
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
        answer: "Pressure shifts it to fewer gas moles.",
      })
      .returning({ id: questions.id });
    if (!row) throw new Error("question insert returned nothing");
    return row.id;
  }

  function classParams(classId: string) {
    return { params: Promise.resolve({ classId }) };
  }

  function doubtParams(doubtId: string) {
    return { params: Promise.resolve({ doubtId }) };
  }

  function post(questionId: string): Request {
    return new Request("http://echo.test", { method: "POST", body: JSON.stringify({ questionId }) });
  }

  async function postAs(student: SessionUser, classId: string, questionId: string): Promise<string> {
    actAs(student);
    const response = await postDoubt(post(questionId), classParams(classId));
    expect(response.status).toBe(201);
    return DoubtResponse.parse(await response.json()).doubt.id;
  }

  async function readWall(viewer: SessionUser, classId: string): Promise<DoubtWallResponse> {
    actAs(viewer);
    return DoubtWallResponse.parse(await (await getWall(new Request("http://echo.test"), classParams(classId))).json());
  }

  it("posts a student's own question with its text, as their doubt", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const questionId = await askQuestion(classId, riya, "Why does pressure shift equilibrium?");
    actAs(riya);

    const response = await postDoubt(post(questionId), classParams(classId));

    expect(response.status).toBe(201);
    expect(DoubtResponse.parse(await response.json())).toEqual({
      doubt: {
        id: expect.any(String),
        text: "Why does pressure shift equilibrium?",
        meTooCount: 0,
        meTooByMe: false,
        postedByMe: true,
        createdAt: expect.any(String),
      },
    });
  });

  it("refuses to post the same question twice", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const questionId = await askQuestion(classId, riya, "Why does pressure shift equilibrium?");
    await postAs(riya, classId, questionId);

    const again = await postDoubt(post(questionId), classParams(classId));

    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ error: { message: "This doubt is already on the wall." } });
  });

  it("refuses to post a follow-up", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const rootId = await askQuestion(classId, riya, "Why does pressure shift equilibrium?");
    const followUpId = await askQuestion(classId, riya, "Explain it more simply", rootId);
    actAs(riya);

    const response = await postDoubt(post(followUpId), classParams(classId));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { message: "Only new doubts can be posted, not follow-ups." },
    });
  });

  it("refuses to post a classmate's question", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const riyasQuestion = await askQuestion(classId, riya, "Why does pressure shift equilibrium?");
    actAs(arjun);

    const response = await postDoubt(post(riyasQuestion), classParams(classId));

    expect(response.status).toBe(404);
  });

  it("counts a classmate's double “Me too” once and shows it as theirs", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const doubtId = await postAs(riya, classId, await askQuestion(classId, riya, "Why does pressure shift equilibrium?"));
    actAs(arjun);

    await addMeToo(new Request("http://echo.test", { method: "PUT" }), doubtParams(doubtId));
    const second = await addMeToo(new Request("http://echo.test", { method: "PUT" }), doubtParams(doubtId));

    expect(second.status).toBe(200);
    expect(DoubtResponse.parse(await second.json()).doubt).toMatchObject({
      meTooCount: 1,
      meTooByMe: true,
      postedByMe: false,
    });
    expect((await readWall(riya, classId)).doubts[0]).toMatchObject({ meTooCount: 1, meTooByMe: false, postedByMe: true });
  });

  it("takes back a “Me too”, and taking it back again changes nothing", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const doubtId = await postAs(riya, classId, await askQuestion(classId, riya, "Why does pressure shift equilibrium?"));
    actAs(arjun);
    await addMeToo(new Request("http://echo.test", { method: "PUT" }), doubtParams(doubtId));

    await removeMeToo(new Request("http://echo.test", { method: "DELETE" }), doubtParams(doubtId));
    const again = await removeMeToo(new Request("http://echo.test", { method: "DELETE" }), doubtParams(doubtId));

    expect(again.status).toBe(200);
    expect(DoubtResponse.parse(await again.json()).doubt).toMatchObject({ meTooCount: 0, meTooByMe: false });
  });

  it("refuses a “Me too” on your own doubt", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const doubtId = await postAs(riya, classId, await askQuestion(classId, riya, "Why does pressure shift equilibrium?"));

    const response = await addMeToo(new Request("http://echo.test", { method: "PUT" }), doubtParams(doubtId));
    const votes = await getDb().select().from(doubtVotes).where(inArray(doubtVotes.doubtId, [doubtId]));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { message: "This is your doubt." } });
    expect(votes).toEqual([]);
  });

  it("hides the wall and its doubts from a student who hasn't joined the class", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const doubtId = await postAs(riya, classId, await askQuestion(classId, riya, "Why does pressure shift equilibrium?"));
    actAs(await createUser("Outsider", "student"));

    const wall = await getWall(new Request("http://echo.test"), classParams(classId));
    const meToo = await addMeToo(new Request("http://echo.test", { method: "PUT" }), doubtParams(doubtId));

    expect(wall.status).toBe(404);
    expect(meToo.status).toBe(404);
  });

  it("never sends a doubt's author, to classmates or to the teacher", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    await postAs(riya, classId, await askQuestion(classId, riya, "Why does pressure shift equilibrium?"));

    actAs(arjun);
    const classmateView = await (await getWall(new Request("http://echo.test"), classParams(classId))).text();
    actAs(teacher);
    const teacherView = await (await getWall(new Request("http://echo.test"), classParams(classId))).text();

    expect(classmateView).toContain("Why does pressure shift equilibrium?");
    expect(classmateView).not.toContain(riya.userId);
    expect(classmateView).not.toContain("Riya");
    expect(teacherView).not.toContain(riya.userId);
    expect(teacherView).not.toContain("Riya");
  });

  it("ranks doubts by “Me too” count, then newest first", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    const meera = await createUser("Meera", "student");
    for (const student of [riya, arjun, meera]) await join(classId, student);
    const oldest = await postAs(riya, classId, await askQuestion(classId, riya, "What is a catalyst?"));
    const popular = await postAs(riya, classId, await askQuestion(classId, riya, "Why does pressure shift equilibrium?"));
    const newest = await postAs(riya, classId, await askQuestion(classId, riya, "What is Kc?"));
    await getDb().update(doubts).set({ createdAt: new Date("2026-11-01T09:00:00Z") }).where(inArray(doubts.id, [oldest]));
    await getDb().update(doubts).set({ createdAt: new Date("2026-11-02T09:00:00Z") }).where(inArray(doubts.id, [popular]));
    await getDb().update(doubts).set({ createdAt: new Date("2026-11-03T09:00:00Z") }).where(inArray(doubts.id, [newest]));
    for (const classmate of [arjun, meera]) {
      actAs(classmate);
      await addMeToo(new Request("http://echo.test", { method: "PUT" }), doubtParams(popular));
    }

    const wall = await readWall(arjun, classId);

    expect(wall.doubts.map((doubt) => [doubt.id, doubt.meTooCount])).toEqual([
      [popular, 2],
      [newest, 0],
      [oldest, 0],
    ]);
  });

  it("pins approved FAQs of published lectures, newest approval first, with their topic", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Le Chatelier's Principle", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    await getDb()
      .insert(faqs)
      .values([
        { lectureId: lecture!.id, question: "Older FAQ?", answer: "Yes.", status: "approved", askedCount: 3, approvedAt: new Date("2026-11-01T09:00:00Z") },
        { lectureId: lecture!.id, question: "Newer FAQ?", answer: "No.", status: "approved", askedCount: 1, approvedAt: new Date("2026-11-02T09:00:00Z") },
        { lectureId: lecture!.id, question: "Draft FAQ?", answer: "Maybe.", status: "draft", askedCount: 9 },
      ]);

    const wall = await readWall(riya, classId);

    expect(wall.pinnedFaqs.map((faq) => [faq.question, faq.lectureTopic, faq.askedCount])).toEqual([
      ["Newer FAQ?", "Le Chatelier's Principle", 1],
      ["Older FAQ?", "Le Chatelier's Principle", 3],
    ]);
  });

  it("lets the class's teacher remove a doubt, and no other teacher", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const doubtId = await postAs(riya, classId, await askQuestion(classId, riya, "Why does pressure shift equilibrium?"));

    actAs(await createUser("Mr Rao", "teacher"));
    const byOtherTeacher = await removeDoubt(new Request("http://echo.test", { method: "DELETE" }), doubtParams(doubtId));
    actAs(riya);
    const byStudent = await removeDoubt(new Request("http://echo.test", { method: "DELETE" }), doubtParams(doubtId));
    actAs(teacher);
    const byTeacher = await removeDoubt(new Request("http://echo.test", { method: "DELETE" }), doubtParams(doubtId));

    expect(byOtherTeacher.status).toBe(404);
    expect(byStudent.status).toBe(403);
    expect(byTeacher.status).toBe(204);
    expect((await readWall(riya, classId)).doubts).toEqual([]);
  });
});
