import { describe, expect, it, vi } from "vitest";
import type { AdapterResult, Completion, CompletionRequest } from "@/contracts/adapters";
import type { TranscriptLine } from "@/contracts/lines";
import { askAboutLecture, type AskAboutLectureDependencies, type AskAboutLectureInput } from "./ask-about-lecture";
import type { LectureQuestionEntry } from "./my-questions";

const LECTURE = {
  id: "11111111-1111-4111-8111-111111111111",
  classId: "22222222-2222-4222-8222-222222222222",
  topic: "Nutrition in Plants",
};
const STUDENT_ID = "33333333-3333-4333-8333-333333333333";
const SAVED_QUESTION = { id: "44444444-4444-4444-8444-444444444444", createdAt: "2026-11-28T10:00:00.000Z" };
const QUERY_EMBEDDING = [0.1, 0.2];

function line(n: number, startMs: number, text: string): TranscriptLine {
  return { id: `aaaaaaaa-0000-4000-8000-00000000000${n}`, startMs, endMs: startMs + 5_000, text };
}

function completion(body: unknown): AdapterResult<Completion> {
  return { ok: true, value: { text: JSON.stringify(body) } };
}

function fakeDependencies() {
  const embed = vi.fn<AskAboutLectureDependencies["embeddings"]["embed"]>(async () => ({
    ok: true,
    value: [QUERY_EMBEDDING],
  }));
  const complete = vi.fn<(request: CompletionRequest) => Promise<AdapterResult<Completion>>>(async () =>
    completion({ answer: "The lecture doesn't cover this.", line: null }),
  );
  const findNearestLectureLines = vi.fn<AskAboutLectureDependencies["findNearestLectureLines"]>(async () => []);
  const findLinesAround = vi.fn<AskAboutLectureDependencies["findLinesAround"]>(async () => []);
  const saveLectureQuestion = vi.fn<(entry: LectureQuestionEntry) => Promise<typeof SAVED_QUESTION>>(
    async () => SAVED_QUESTION,
  );
  const deps: AskAboutLectureDependencies = {
    embeddings: { embed },
    languageModel: { complete },
    findNearestLectureLines,
    findLinesAround,
    saveLectureQuestion,
  };
  return { deps, embed, complete, findNearestLectureLines, findLinesAround, saveLectureQuestion };
}

function question(fields: Partial<AskAboutLectureInput> = {}): AskAboutLectureInput {
  return {
    lecture: LECTURE,
    studentId: STUDENT_ID,
    requestId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    heardText: "what are stomata",
    finalText: "What are stomata?",
    contextLineId: null,
    answerLanguage: "en",
    ...fields,
  };
}

describe("askAboutLecture", () => {
  it("answers from the nearest lines, cites the line the model chose and saves the question", async () => {
    const fake = fakeDependencies();
    const pores = line(1, 40_000, "Leaves have tiny pores called stomata.");
    const gases = line(2, 45_000, "Air goes in and out through them.");
    fake.findNearestLectureLines.mockResolvedValue([pores, gases]);
    fake.complete.mockResolvedValue(completion({ answer: "Stomata are tiny pores on a leaf.", line: "L1" }));

    const outcome = await askAboutLecture(fake.deps, question());

    expect(outcome).toEqual({
      ok: true,
      question: {
        id: SAVED_QUESTION.id,
        lectureId: LECTURE.id,
        text: "What are stomata?",
        contextLine: null,
        citedLine: { id: pores.id, startMs: 40_000, text: "Leaves have tiny pores called stomata." },
        answer: "Stomata are tiny pores on a leaf.",
        status: "answered",
        sharedWithClass: false,
        createdAt: SAVED_QUESTION.createdAt,
      },
    });
    expect(fake.embed).toHaveBeenCalledWith(["What are stomata?"], "query");
    expect(fake.findNearestLectureLines).toHaveBeenCalledWith(LECTURE.id, QUERY_EMBEDDING);
    expect(fake.findLinesAround).not.toHaveBeenCalled();
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith({
      classId: LECTURE.classId,
      lectureId: LECTURE.id,
      studentId: STUDENT_ID,
      requestId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      heardText: "what are stomata",
      finalText: "What are stomata?",
      answer: "Stomata are tiny pores on a leaf.",
      contextLineId: null,
      citedLineId: pores.id,
    });
  });

  it("adds the lines around the context line, without repeats, in time order", async () => {
    const fake = fakeDependencies();
    const opening = line(1, 0, "Good morning, everyone.");
    const pores = line(2, 40_000, "Leaves have tiny pores called stomata.");
    const gases = line(3, 45_000, "Air goes in and out through them.");
    const sunlight = line(4, 90_000, "Sunlight gives plants energy.");
    fake.findNearestLectureLines.mockResolvedValue([sunlight, pores]);
    fake.findLinesAround.mockResolvedValue([opening, pores, gases]);
    fake.complete.mockResolvedValue(completion({ answer: "Air goes in through the pores.", line: "L3" }));

    const outcome = await askAboutLecture(fake.deps, question({ contextLineId: gases.id }));

    expect(fake.findLinesAround).toHaveBeenCalledWith(LECTURE.id, gases.id);
    expect(JSON.parse(fake.complete.mock.calls[0]![0].messages[0]!.content)).toMatchObject({
      lines: [
        { label: "L1", text: "Good morning, everyone." },
        { label: "L2", text: "Leaves have tiny pores called stomata." },
        { label: "L3", text: "Air goes in and out through them." },
        { label: "L4", text: "Sunlight gives plants energy." },
      ],
      askingAbout: "L3",
    });
    expect(outcome).toMatchObject({
      ok: true,
      question: {
        contextLine: { id: gases.id, startMs: 45_000, text: "Air goes in and out through them." },
        citedLine: { id: gases.id },
      },
    });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ contextLineId: gases.id, citedLineId: gases.id }),
    );
  });

  it("refuses a context line that is not in the lecture before spending any quota", async () => {
    const fake = fakeDependencies();
    fake.findLinesAround.mockResolvedValue([]);

    const outcome = await askAboutLecture(fake.deps, question({ contextLineId: "bbbbbbbb-0000-4000-8000-000000000001" }));

    expect(outcome).toEqual({ ok: false, failure: { reason: "context_line_not_found" } });
    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.complete).not.toHaveBeenCalled();
    expect(fake.saveLectureQuestion).not.toHaveBeenCalled();
  });

  it("saves a not-covered question when the model cites no line", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);
    fake.complete.mockResolvedValue(completion({ answer: "Your teacher didn't cover this. Ask in class!", line: "L7" }));

    const outcome = await askAboutLecture(fake.deps, question({ finalText: "What is a black hole?" }));

    expect(outcome).toMatchObject({
      ok: true,
      question: { citedLine: null, answer: "Your teacher didn't cover this. Ask in class!" },
    });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ citedLineId: null }),
    );
  });

  it("answers a lecture with no transcript lines in the student's language without calling the model", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([]);

    const outcome = await askAboutLecture(fake.deps, question({ answerLanguage: "hinglish" }));

    const expectedAnswer =
      "Yeh mujhe lecture mein nahi mila. Ise still unclear mark karo, tumhare teacher class mein samjha denge.";
    expect(fake.complete).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ ok: true, question: { answer: expectedAnswer, citedLine: null } });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ answer: expectedAnswer, citedLineId: null }),
    );
  });

  it("asks the model in the student's answer language", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);

    await askAboutLecture(fake.deps, question({ answerLanguage: "hi" }));

    expect(fake.complete.mock.calls[0]![0].instructions).toContain("Hindi (Devanagari script)");
  });

  it("reports a missing embeddings key without saving", async () => {
    const fake = fakeDependencies();
    fake.embed.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });

    const outcome = await askAboutLecture(fake.deps, question());

    expect(outcome).toEqual({
      ok: false,
      failure: { reason: "key_not_set", service: "embeddings", missing: ["GEMINI_API_KEY"] },
    });
    expect(fake.saveLectureQuestion).not.toHaveBeenCalled();
  });

  it("reports a language-model provider error without saving", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);
    fake.complete.mockResolvedValue({ ok: false, reason: "provider_error", message: "503 overloaded" });

    const outcome = await askAboutLecture(fake.deps, question());

    expect(outcome).toEqual({
      ok: false,
      failure: { reason: "provider_error", service: "language_model", message: "503 overloaded" },
    });
    expect(fake.saveLectureQuestion).not.toHaveBeenCalled();
  });

  it("treats an unreadable model reply as a provider error without saving", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);
    fake.complete.mockResolvedValue({ ok: true, value: { text: "Stomata are pores." } });

    const outcome = await askAboutLecture(fake.deps, question());

    expect(outcome).toMatchObject({ ok: false, failure: { reason: "provider_error", service: "language_model" } });
    expect(fake.saveLectureQuestion).not.toHaveBeenCalled();
  });
});
