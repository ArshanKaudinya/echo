import { eq, inArray } from "drizzle-orm";
import { after } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import { BuildGlossaryResponse } from "@/contracts/glossary";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, glossaryTerms, lectures, segments, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { POST as buildGlossary } from "./[lectureId]/glossary/route";
import { POST as publishLecture } from "./[lectureId]/publish/route";

const adapters = vi.hoisted(() => ({
  languageModel: { isConfigured: vi.fn(), complete: vi.fn() },
  embeddings: { isConfigured: vi.fn(), embed: vi.fn() },
}));

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));
vi.mock("@/server/adapters", () => ({
  getLanguageModel: () => adapters.languageModel,
  getEmbeddings: () => adapters.embeddings,
}));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("lecture glossary API against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    adapters.languageModel.complete.mockReset();
    adapters.embeddings.embed.mockReset();
    vi.mocked(after).mockReset();
  });

  afterEach(async () => {
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createTeacher(name: string): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role: "teacher" }).returning();
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    return { userId: row.id, name, role: "teacher" };
  }

  async function createLecture(teacher: SessionUser, status: LectureStatus): Promise<string> {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [klass] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    if (!klass) throw new Error("class insert returned nothing");
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass.id, topic: "Equilibrium", status, publishedAt: status === "published" ? new Date() : null })
      .returning();
    if (!lecture) throw new Error("lecture insert returned nothing");
    await getDb().insert(segments).values({
      lectureId: lecture.id,
      position: 0,
      startMs: 0,
      endMs: 30_000,
      text: "Le Chatelier's principle says the equilibrium shifts.",
      transcription: "transcribed",
      audioPath: `lectures/${lecture.id}/0000.webm`,
    });
    return lecture.id;
  }

  function post(lectureId: string) {
    return [new Request("http://echo.test", { method: "POST" }), { params: Promise.resolve({ lectureId }) }] as const;
  }

  it("learns the terms of a published lecture and returns them", async () => {
    const teacher = await createTeacher("Mrs Iyer");
    const lectureId = await createLecture(teacher, "published");
    vi.mocked(getSession).mockResolvedValue(teacher);
    adapters.languageModel.complete.mockResolvedValue({
      ok: true,
      value: { text: '{"terms":["Le Chatelier\'s principle","equilibrium"]}' },
    });

    const response = await buildGlossary(...post(lectureId));
    const [lecture] = await getDb().select({ glossaryBuiltAt: lectures.glossaryBuiltAt }).from(lectures).where(eq(lectures.id, lectureId));

    expect(response.status).toBe(200);
    expect(BuildGlossaryResponse.parse(await response.json()).terms.map((term) => term.term)).toEqual([
      "equilibrium",
      "Le Chatelier's principle",
    ]);
    expect(lecture?.glossaryBuiltAt).toBeInstanceOf(Date);
  });

  it("refuses a lecture that isn't published yet", async () => {
    const teacher = await createTeacher("Mrs Iyer");
    const lectureId = await createLecture(teacher, "draft");
    vi.mocked(getSession).mockResolvedValue(teacher);

    const response = await buildGlossary(...post(lectureId));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: "conflict", message: "Publish the lecture first." } });
    expect(adapters.languageModel.complete).not.toHaveBeenCalled();
  });

  it("hides another teacher's lecture", async () => {
    const owner = await createTeacher("Mrs Iyer");
    const lectureId = await createLecture(owner, "published");
    vi.mocked(getSession).mockResolvedValue(await createTeacher("Mr Rao"));

    const response = await buildGlossary(...post(lectureId));

    expect(response.status).toBe(404);
  });

  it("says the language-model key is not set", async () => {
    const teacher = await createTeacher("Mrs Iyer");
    const lectureId = await createLecture(teacher, "published");
    vi.mocked(getSession).mockResolvedValue(teacher);
    adapters.languageModel.complete.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });

    const response = await buildGlossary(...post(lectureId));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: {
        code: "key_not_set",
        message: "Language-model key not set (GEMINI_API_KEY), so Echo can't learn this lecture's terms yet.",
      },
    });
  });

  it("learns the glossary after publishing responds, and a failure there leaves the lecture published", async () => {
    const teacher = await createTeacher("Mrs Iyer");
    const lectureId = await createLecture(teacher, "draft");
    vi.mocked(getSession).mockResolvedValue(teacher);
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [Array.from({ length: 1536 }, () => 0.5)] });
    adapters.languageModel.complete.mockResolvedValue({ ok: false, reason: "provider_error", message: "HTTP 503" });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await publishLecture(...post(lectureId));
    expect(response.status).toBe(200);
    expect(adapters.languageModel.complete).not.toHaveBeenCalled();
    const [scheduled] = vi.mocked(after).mock.calls[0]!;
    await (scheduled as () => Promise<void>)();
    const [lecture] = await getDb().select().from(lectures).where(eq(lectures.id, lectureId));

    expect(adapters.languageModel.complete).toHaveBeenCalledOnce();
    expect(logged).toHaveBeenCalledWith(expect.stringContaining("HTTP 503"));
    expect(lecture).toMatchObject({ status: "published", glossaryBuiltAt: null });
    logged.mockRestore();
  });

  it("stores the glossary learnt after publishing", async () => {
    const teacher = await createTeacher("Mrs Iyer");
    const lectureId = await createLecture(teacher, "draft");
    vi.mocked(getSession).mockResolvedValue(teacher);
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [Array.from({ length: 1536 }, () => 0.5)] });
    adapters.languageModel.complete.mockResolvedValue({ ok: true, value: { text: '{"terms":["Le Chatelier\'s principle"]}' } });

    await publishLecture(...post(lectureId));
    const [scheduled] = vi.mocked(after).mock.calls[0]!;
    await (scheduled as () => Promise<void>)();
    const stored = await getDb().select({ term: glossaryTerms.term }).from(glossaryTerms).where(eq(glossaryTerms.lectureId, lectureId));

    expect(stored).toEqual([{ term: "Le Chatelier's principle" }]);
  });
});
