import { eq, inArray, like, or } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DraftFaqsResponse, FaqResponse } from "@/contracts/faqs";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import {
  classes,
  doubtVotes,
  doubts,
  faqs,
  lectures,
  memberships,
  questionSegments,
  questions,
  rateLimits,
  segments,
  users,
} from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { POST as draftFaqs } from "../lectures/[lectureId]/faqs/draft/route";
import { POST as approveFaq } from "./[faqId]/approve/route";
import { DELETE as deleteFaq, PATCH as editFaq } from "./[faqId]/route";

const languageModel = vi.hoisted(() => ({ isConfigured: vi.fn(), complete: vi.fn() }));

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/server/adapters", () => ({ getLanguageModel: () => languageModel }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("FAQ API against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    languageModel.complete.mockReset();
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length === 0) return;
    await getDb()
      .delete(rateLimits)
      .where(or(...userIds.map((userId) => like(rateLimits.key, `%:${userId}`))));
    await getDb().delete(users).where(inArray(users.id, userIds));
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

  /** A class with a published one-segment lecture; each given question was asked by its own student and cited it. */
  async function lectureWithQuestions(teacher: SessionUser, questionTexts: string[]) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Equilibrium", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId: lecture!.id,
        position: 0,
        startMs: 0,
        endMs: 30_000,
        text: "Pressure shifts the equilibrium towards fewer moles of gas.",
        transcription: "transcribed",
        audioPath: `lectures/${lecture!.id}/0000.webm`,
      })
      .returning({ id: segments.id });
    const questionIds: string[] = [];
    for (const [index, finalText] of questionTexts.entries()) {
      const student = await createUser(`Student ${index}`, "student");
      await getDb().insert(memberships).values({ classId: classRow!.id, userId: student.userId });
      const [question] = await getDb()
        .insert(questions)
        .values({ classId: classRow!.id, studentId: student.userId, heardText: finalText, finalText, answer: "Fewer gas moles." })
        .returning({ id: questions.id });
      await getDb().insert(questionSegments).values({ questionId: question!.id, segmentId: segment!.id, rank: 1 });
      questionIds.push(question!.id);
    }
    return { classId: classRow!.id, lectureId: lecture!.id, questionIds };
  }

  function draftsReply(drafts: { question: string; answer: string; sources: string[] }[]) {
    languageModel.complete.mockResolvedValue({ ok: true, value: { text: JSON.stringify({ faqs: drafts }) } });
  }

  async function draft(lectureId: string) {
    return draftFaqs(new Request("http://echo.test", { method: "POST" }), { params: Promise.resolve({ lectureId }) });
  }

  function faqParams(faqId: string) {
    return { params: Promise.resolve({ faqId }) };
  }

  async function approve(faqId: string) {
    return approveFaq(new Request("http://echo.test", { method: "POST" }), faqParams(faqId));
  }

  it("drafts FAQs weighted by questions and “Me too” taps on their doubts", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { classId, lectureId, questionIds } = await lectureWithQuestions(teacher, [
      "Why does pressure shift equilibrium?",
      "why does pressure shift equilibrium? ",
      "What is a catalyst?",
    ]);
    const [doubt] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId, questionId: questionIds[2]!, authorId: (await createUser("Author", "student")).userId, text: "What is a catalyst?" })
      .returning({ id: doubts.id });
    const classmates = [await createUser("Classmate A", "student"), await createUser("Classmate B", "student")];
    await getDb().insert(doubtVotes).values(classmates.map((classmate) => ({ doubtId: doubt!.id, userId: classmate.userId })));
    draftsReply([
      { question: "Why does pressure shift equilibrium?", answer: "Towards fewer gas moles.", sources: ["Q1", "Q2"] },
    ]);
    actAs(teacher);

    const response = await draft(lectureId);
    const sent = JSON.parse(languageModel.complete.mock.calls[0]![0].messages[0].content);

    expect(response.status).toBe(200);
    expect(sent.questions).toEqual([
      { label: "Q1", question: "What is a catalyst?", askedBy: 3, answerGiven: "Fewer gas moles." },
      { label: "Q2", question: expect.stringMatching(/^why does pressure shift equilibrium\?/i), askedBy: 2, answerGiven: "Fewer gas moles." },
    ]);
    expect(DraftFaqsResponse.parse(await response.json()).faqs).toEqual([
      {
        id: expect.any(String),
        lectureId,
        question: "Why does pressure shift equilibrium?",
        answer: "Towards fewer gas moles.",
        status: "draft",
        askedCount: 5,
        approvedAt: null,
      },
    ]);
  });

  it("refuses to draft from fewer than two questions without calling the model", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureWithQuestions(teacher, ["What is a catalyst?"]);
    actAs(teacher);

    const response = await draft(lectureId);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { message: "Echo needs at least 2 student questions from this lecture to draft FAQs." },
    });
    expect(languageModel.complete).not.toHaveBeenCalled();
  });

  it("says the language-model key is not set", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureWithQuestions(teacher, ["What is a catalyst?", "What is Kc?"]);
    languageModel.complete.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });
    actAs(teacher);

    const response = await draft(lectureId);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "key_not_set", message: "Language-model key not set (GEMINI_API_KEY), so Echo can't draft FAQs." },
    });
  });

  it("replaces drafts on a redraft and keeps approved FAQs", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureWithQuestions(teacher, ["What is a catalyst?", "What is Kc?"]);
    actAs(teacher);
    draftsReply([
      { question: "What is a catalyst?", answer: "It speeds up both directions.", sources: ["Q1"] },
      { question: "What is Kc?", answer: "The equilibrium constant.", sources: ["Q2"] },
    ]);
    const first = DraftFaqsResponse.parse(await (await draft(lectureId)).json()).faqs;
    const kept = first.find((faq) => faq.question === "What is Kc?")!;
    await approve(kept.id);
    draftsReply([{ question: "Does a catalyst shift equilibrium?", answer: "No.", sources: ["Q1"] }]);

    const redrafted = DraftFaqsResponse.parse(await (await draft(lectureId)).json()).faqs;
    const stored = await getDb().select({ question: faqs.question, status: faqs.status }).from(faqs).where(eq(faqs.lectureId, lectureId));

    expect(redrafted.map((faq) => [faq.question, faq.status])).toEqual([
      ["What is Kc?", "approved"],
      ["Does a catalyst shift equilibrium?", "draft"],
    ]);
    expect(stored).toHaveLength(2);
    expect(JSON.parse(languageModel.complete.mock.calls[1]![0].messages[0].content).alreadyApproved).toEqual(["What is Kc?"]);
  });

  it("approves an FAQ once and keeps its first approval time when approved again", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureWithQuestions(teacher, ["What is a catalyst?", "What is Kc?"]);
    actAs(teacher);
    draftsReply([{ question: "What is a catalyst?", answer: "It speeds up both directions.", sources: ["Q1"] }]);
    const [drafted] = DraftFaqsResponse.parse(await (await draft(lectureId)).json()).faqs;

    const first = FaqResponse.parse(await (await approve(drafted!.id)).json()).faq;
    const second = FaqResponse.parse(await (await approve(drafted!.id)).json()).faq;

    expect(first).toMatchObject({ status: "approved", approvedAt: expect.any(String) });
    expect(second).toEqual(first);
  });

  it("edits and deletes an FAQ", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureWithQuestions(teacher, ["What is a catalyst?", "What is Kc?"]);
    actAs(teacher);
    draftsReply([{ question: "What is a catalyst?", answer: "It speeds up both directions.", sources: ["Q1"] }]);
    const [drafted] = DraftFaqsResponse.parse(await (await draft(lectureId)).json()).faqs;

    const edited = await editFaq(
      new Request("http://echo.test", { method: "PATCH", body: JSON.stringify({ answer: "A catalyst speeds up both reactions equally." }) }),
      faqParams(drafted!.id),
    );
    const deleted = await deleteFaq(new Request("http://echo.test", { method: "DELETE" }), faqParams(drafted!.id));
    const remaining = await getDb().select().from(faqs).where(eq(faqs.lectureId, lectureId));

    expect(FaqResponse.parse(await edited.json()).faq).toMatchObject({
      question: "What is a catalyst?",
      answer: "A catalyst speeds up both reactions equally.",
    });
    expect(deleted.status).toBe(204);
    expect(remaining).toEqual([]);
  });

  it("refuses an empty edit", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureWithQuestions(teacher, ["What is a catalyst?", "What is Kc?"]);
    actAs(teacher);
    draftsReply([{ question: "What is a catalyst?", answer: "It speeds up both directions.", sources: ["Q1"] }]);
    const [drafted] = DraftFaqsResponse.parse(await (await draft(lectureId)).json()).faqs;

    const response = await editFaq(
      new Request("http://echo.test", { method: "PATCH", body: JSON.stringify({}) }),
      faqParams(drafted!.id),
    );

    expect(response.status).toBe(400);
  });

  it("hides a lecture's FAQs from another teacher", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureWithQuestions(teacher, ["What is a catalyst?", "What is Kc?"]);
    actAs(teacher);
    draftsReply([{ question: "What is a catalyst?", answer: "It speeds up both directions.", sources: ["Q1"] }]);
    const [drafted] = DraftFaqsResponse.parse(await (await draft(lectureId)).json()).faqs;
    actAs(await createUser("Mr Rao", "teacher"));
    languageModel.complete.mockClear();

    const drafting = await draft(lectureId);
    const approving = await approve(drafted!.id);
    const editing = await editFaq(
      new Request("http://echo.test", { method: "PATCH", body: JSON.stringify({ answer: "Hijacked." }) }),
      faqParams(drafted!.id),
    );
    const deleting = await deleteFaq(new Request("http://echo.test", { method: "DELETE" }), faqParams(drafted!.id));
    const [stored] = await getDb().select().from(faqs).where(eq(faqs.id, drafted!.id));

    expect([drafting.status, approving.status, editing.status, deleting.status]).toEqual([404, 404, 404, 404]);
    expect(languageModel.complete).not.toHaveBeenCalled();
    expect(stored).toMatchObject({ status: "draft", answer: "It speeds up both directions." });
  });
});
