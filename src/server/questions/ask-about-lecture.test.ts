import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdapterResult, Completion, CompletionRequest } from "@/contracts/adapters";
import type { TranscriptLine } from "@/contracts/lines";
import type { MyQuestion } from "@/contracts/student";
import { askAboutLecture, type AskAboutLectureDependencies, type AskAboutLectureInput } from "./ask-about-lecture";
import type { LectureQuestionEntry, SaveLectureQuestionResult } from "./my-questions";

const LECTURE = {
  id: "11111111-1111-4111-8111-111111111111",
  classId: "22222222-2222-4222-8222-222222222222",
  topic: "Nutrition in Plants",
};
const STUDENT_ID = "33333333-3333-4333-8333-333333333333";
const SAVED_QUESTION = { kind: "saved", id: "44444444-4444-4444-8444-444444444444", createdAt: "2026-11-28T10:00:00.000Z" } as const;
const QUERY_EMBEDDING = [0.1, 0.2];
const NO_MATCH_EN = "I couldn't find this in the lecture's lines.";

function line(n: number, startMs: number, text: string): TranscriptLine {
  return { id: `aaaaaaaa-0000-4000-8000-00000000000${n}`, startMs, endMs: startMs + 5_000, text };
}

function completion(body: unknown): AdapterResult<Completion> {
  return { ok: true, value: { text: JSON.stringify(body) } };
}

function promptedLineTexts(complete: ReturnType<typeof fakeDependencies>["complete"]): string[] {
  const message = JSON.parse(complete.mock.calls[0]![0].messages[0]!.content) as { lines: { text: string }[] };
  return message.lines.map((promptLine) => promptLine.text);
}

function fakeDependencies() {
  const embed = vi.fn<AskAboutLectureDependencies["embeddings"]["embed"]>(async () => ({
    ok: true,
    value: [QUERY_EMBEDDING],
  }));
  const complete = vi.fn<(request: CompletionRequest) => Promise<AdapterResult<Completion>>>(async () =>
    completion({ answer: "", line: null }),
  );
  const lectureHasLines = vi.fn<AskAboutLectureDependencies["lectureHasLines"]>(async () => true);
  const lectureHasUncaptionedParts = vi.fn<AskAboutLectureDependencies["lectureHasUncaptionedParts"]>(async () => false);
  const findNearestLectureLines = vi.fn<AskAboutLectureDependencies["findNearestLectureLines"]>(async () => []);
  const findLinesAround = vi.fn<AskAboutLectureDependencies["findLinesAround"]>(async () => []);
  const findParentQuestion = vi.fn<AskAboutLectureDependencies["findParentQuestion"]>(async () => null);
  const saveLectureQuestion = vi.fn<(entry: LectureQuestionEntry) => Promise<SaveLectureQuestionResult>>(
    async () => SAVED_QUESTION,
  );
  const findMyQuestionByRequest = vi.fn<AskAboutLectureDependencies["findMyQuestionByRequest"]>(async () => null);
  const deps: AskAboutLectureDependencies = {
    embeddings: { embed },
    languageModel: { complete },
    lectureHasLines,
    lectureHasUncaptionedParts,
    findNearestLectureLines,
    findLinesAround,
    findParentQuestion,
    saveLectureQuestion,
    findMyQuestionByRequest,
  };
  return {
    deps,
    embed,
    complete,
    lectureHasLines,
    lectureHasUncaptionedParts,
    findNearestLectureLines,
    findLinesAround,
    findParentQuestion,
    saveLectureQuestion,
    findMyQuestionByRequest,
  };
}

function question(fields: Partial<AskAboutLectureInput> = {}): AskAboutLectureInput {
  return {
    lecture: LECTURE,
    studentId: STUDENT_ID,
    requestId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    heardText: "what are stomata",
    finalText: "What are stomata?",
    contextLineId: null,
    followUpOf: null,
    answerLanguage: "en",
    ...fields,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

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
      created: true,
      question: {
        id: SAVED_QUESTION.id,
        lectureId: LECTURE.id,
        followUpOf: null,
        text: "What are stomata?",
        contextLine: null,
        citedLine: { id: pores.id, startMs: 40_000, text: "Leaves have tiny pores called stomata." },
        answer: "Stomata are tiny pores on a leaf.",
        abstainReason: null,
        status: "answered",
        sharedWithClass: false,
        teacherReply: null,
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
      abstainReason: null,
      contextLineId: null,
      citedLineId: pores.id,
      parentQuestionId: null,
    });
    expect(fake.lectureHasUncaptionedParts).not.toHaveBeenCalled();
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

  it("keeps the tapped line and the cited line apart when the model answers from a different line", async () => {
    const fake = fakeDependencies();
    const pores = line(1, 40_000, "Leaves have tiny pores called stomata.");
    const gases = line(2, 45_000, "Air goes in and out through them.");
    fake.findLinesAround.mockResolvedValue([pores, gases]);
    fake.complete.mockResolvedValue(completion({ answer: "The pores are called stomata.", line: "L1" }));

    const outcome = await askAboutLecture(fake.deps, question({ contextLineId: gases.id, finalText: "Through what?" }));

    expect(outcome).toMatchObject({
      ok: true,
      question: {
        contextLine: { id: gases.id, text: "Air goes in and out through them." },
        citedLine: { id: pores.id, text: "Leaves have tiny pores called stomata." },
        answer: "The pores are called stomata.",
      },
    });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ contextLineId: gases.id, citedLineId: pores.id }),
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

  it("saves the fixed no-match message, never the model's text, when the model cites no line", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);
    fake.complete.mockResolvedValue(completion({ answer: "A black hole is a collapsed star.", line: null }));

    const outcome = await askAboutLecture(fake.deps, question({ finalText: "What is a black hole?" }));

    expect(outcome).toMatchObject({
      ok: true,
      question: { citedLine: null, answer: NO_MATCH_EN, abstainReason: "no_match" },
    });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ answer: NO_MATCH_EN, abstainReason: "no_match", citedLineId: null }),
    );
  });

  it("says parts have no captions yet when the lecture has uncaptioned parts", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);
    fake.complete.mockResolvedValue(completion({ answer: "A black hole is a collapsed star.", line: null }));
    fake.lectureHasUncaptionedParts.mockResolvedValue(true);

    const outcome = await askAboutLecture(fake.deps, question({ finalText: "What is a black hole?" }));

    const expectedAnswer = "Parts of this lecture have no captions yet, so I couldn't check those.";
    expect(fake.lectureHasUncaptionedParts).toHaveBeenCalledWith(LECTURE.id);
    expect(outcome).toMatchObject({
      ok: true,
      question: { citedLine: null, answer: expectedAnswer, abstainReason: "captions_incomplete" },
    });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ answer: expectedAnswer, abstainReason: "captions_incomplete", citedLineId: null }),
    );
  });

  it("says parts have no captions yet in Hindi and in Hinglish", async () => {
    const hindi = fakeDependencies();
    hindi.lectureHasLines.mockResolvedValue(false);
    hindi.lectureHasUncaptionedParts.mockResolvedValue(true);
    const hinglish = fakeDependencies();
    hinglish.lectureHasLines.mockResolvedValue(false);
    hinglish.lectureHasUncaptionedParts.mockResolvedValue(true);

    const inHindi = await askAboutLecture(hindi.deps, question({ answerLanguage: "hi" }));
    const inHinglish = await askAboutLecture(hinglish.deps, question({ answerLanguage: "hinglish" }));

    expect(inHindi).toMatchObject({
      ok: true,
      question: { answer: "इस लेक्चर के कुछ हिस्सों के कैप्शन अभी नहीं हैं, इसलिए उन्हें चेक नहीं किया जा सका।" },
    });
    expect(inHinglish).toMatchObject({
      ok: true,
      question: { answer: "Is lecture ke kuch hisson ke captions abhi nahi hain, isliye unhe check nahi kiya ja saka." },
    });
  });

  it("treats a label that names none of the lines as not covered, never as a citation", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);
    fake.complete.mockResolvedValue(completion({ answer: "Black holes bend light.", line: "L7" }));

    const outcome = await askAboutLecture(fake.deps, question({ finalText: "What is a black hole?", answerLanguage: "hi" }));

    const expectedAnswer = "मुझे यह लेक्चर की लाइनों में नहीं मिला।";
    expect(outcome).toMatchObject({ ok: true, question: { citedLine: null, answer: expectedAnswer } });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ answer: expectedAnswer, citedLineId: null }),
    );
  });

  it("saves the question as not covered when its cited line is deleted before the save", async () => {
    const fake = fakeDependencies();
    const pores = line(1, 40_000, "Leaves have tiny pores called stomata.");
    fake.findNearestLectureLines.mockResolvedValue([pores]);
    fake.complete.mockResolvedValue(completion({ answer: "Stomata are tiny pores on a leaf.", line: "L1" }));
    fake.saveLectureQuestion.mockResolvedValueOnce({ kind: "cited_line_missing" });

    const outcome = await askAboutLecture(fake.deps, question());

    expect(outcome).toMatchObject({ ok: true, question: { citedLine: null, answer: NO_MATCH_EN } });
    expect(fake.saveLectureQuestion).toHaveBeenCalledTimes(2);
    expect(fake.saveLectureQuestion).toHaveBeenNthCalledWith(1, expect.objectContaining({ citedLineId: pores.id }));
    expect(fake.saveLectureQuestion).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ answer: NO_MATCH_EN, citedLineId: null }),
    );
  });

  it("refuses the question when its context line is deleted before the save", async () => {
    const fake = fakeDependencies();
    const gases = line(2, 45_000, "Air goes in and out through them.");
    fake.findLinesAround.mockResolvedValue([gases]);
    fake.complete.mockResolvedValue(completion({ answer: "Air moves through the pores.", line: "L1" }));
    fake.saveLectureQuestion.mockResolvedValueOnce({ kind: "context_line_missing" });

    const outcome = await askAboutLecture(fake.deps, question({ contextLineId: gases.id }));

    expect(outcome).toEqual({ ok: false, failure: { reason: "context_line_not_found" } });
  });

  it("answers a lecture with no transcript lines in the student's language before embedding anything", async () => {
    const fake = fakeDependencies();
    fake.lectureHasLines.mockResolvedValue(false);

    const outcome = await askAboutLecture(fake.deps, question({ answerLanguage: "hinglish" }));

    const expectedAnswer = "Mujhe yeh lecture ki lines mein nahi mila.";
    expect(fake.lectureHasLines).toHaveBeenCalledWith(LECTURE.id);
    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.complete).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ ok: true, question: { answer: expectedAnswer, citedLine: null } });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ answer: expectedAnswer, citedLineId: null }),
    );
  });

  it("answers from the lines around the asked line when embedding fails", async () => {
    const fake = fakeDependencies();
    const pores = line(1, 40_000, "Leaves have tiny pores called stomata.");
    const gases = line(2, 45_000, "Air goes in and out through them.");
    fake.findLinesAround.mockResolvedValue([pores, gases]);
    fake.embed.mockResolvedValue({ ok: false, reason: "provider_error", message: "503 overloaded" });
    fake.complete.mockResolvedValue(completion({ answer: "Through tiny pores.", line: "L2" }));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const outcome = await askAboutLecture(fake.deps, question({ contextLineId: gases.id }));

    expect(fake.findNearestLectureLines).not.toHaveBeenCalled();
    expect(promptedLineTexts(fake.complete)).toEqual([
      "Leaves have tiny pores called stomata.",
      "Air goes in and out through them.",
    ]);
    expect(outcome).toMatchObject({ ok: true, question: { citedLine: { id: gases.id }, answer: "Through tiny pores." } });
  });

  it("answers from the lines around the asked line when vector search fails", async () => {
    const fake = fakeDependencies();
    const gases = line(2, 45_000, "Air goes in and out through them.");
    fake.findLinesAround.mockResolvedValue([gases]);
    fake.findNearestLectureLines.mockRejectedValue(new Error("index unavailable"));
    fake.complete.mockResolvedValue(completion({ answer: "Air moves in and out.", line: "L1" }));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const outcome = await askAboutLecture(fake.deps, question({ contextLineId: gases.id }));

    expect(promptedLineTexts(fake.complete)).toEqual(["Air goes in and out through them."]);
    expect(outcome).toMatchObject({ ok: true, question: { citedLine: { id: gases.id } } });
  });

  it("lets a vector search failure through when there is no asked line to fall back on", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockRejectedValue(new Error("index unavailable"));

    await expect(askAboutLecture(fake.deps, question())).rejects.toThrow("index unavailable");
    expect(fake.saveLectureQuestion).not.toHaveBeenCalled();
  });

  it("returns the question a repeated request id already created", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);
    fake.complete.mockResolvedValue(completion({ answer: "Stomata are tiny pores on a leaf.", line: "L1" }));
    fake.saveLectureQuestion.mockResolvedValue({ kind: "duplicate_request" });
    const existing: MyQuestion = {
      id: "55555555-5555-4555-8555-555555555555",
      lectureId: LECTURE.id,
      followUpOf: null,
      text: "What are stomata?",
      contextLine: null,
      citedLine: null,
      answer: NO_MATCH_EN,
      abstainReason: "no_match",
      status: "answered",
      sharedWithClass: false,
      teacherReply: null,
      createdAt: "2026-11-28T09:59:59.000Z",
    };
    fake.findMyQuestionByRequest.mockResolvedValue(existing);

    const outcome = await askAboutLecture(fake.deps, question());

    expect(fake.findMyQuestionByRequest).toHaveBeenCalledWith(STUDENT_ID, "7c9e6679-7425-40de-944b-e07fc1f90ae7");
    expect(outcome).toEqual({ ok: true, created: false, question: existing });
  });

  it("asks the model in the student's answer language", async () => {
    const fake = fakeDependencies();
    fake.findNearestLectureLines.mockResolvedValue([line(1, 40_000, "Leaves have tiny pores called stomata.")]);

    await askAboutLecture(fake.deps, question({ answerLanguage: "hi" }));

    expect(fake.complete.mock.calls[0]![0].instructions).toContain("Hindi (Devanagari script)");
  });

  it("reports a missing embeddings key without saving when there is no asked line", async () => {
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

describe("askAboutLecture, explaining an earlier question more simply", () => {
  const PARENT_ID = "66666666-6666-4666-8666-666666666666";

  it("answers only from the lines around the parent's context and cited lines, with the parent's answer in the prompt", async () => {
    const fake = fakeDependencies();
    const pores = line(1, 40_000, "Leaves have tiny pores called stomata.");
    const gases = line(2, 45_000, "Air goes in and out through them.");
    const sunlight = line(3, 90_000, "Sunlight gives plants energy.");
    const chlorophyll = line(4, 95_000, "Chlorophyll catches the sunlight.");
    fake.findParentQuestion.mockResolvedValue({
      id: PARENT_ID,
      text: "Why do leaves need pores?",
      answer: "Stomata regulate gas exchange.",
      contextLineId: gases.id,
      citedLineId: sunlight.id,
    });
    fake.findLinesAround.mockImplementation(async (_lectureId, lineId) =>
      lineId === gases.id ? [pores, gases] : [sunlight, chlorophyll],
    );
    fake.complete.mockResolvedValue(completion({ answer: "Leaves breathe through tiny holes.", line: "L2" }));

    const outcome = await askAboutLecture(
      fake.deps,
      question({ finalText: "Explain it more simply", followUpOf: PARENT_ID }),
    );

    expect(fake.findParentQuestion).toHaveBeenCalledWith(PARENT_ID, STUDENT_ID, LECTURE.id);
    expect(fake.findLinesAround).toHaveBeenCalledWith(LECTURE.id, gases.id);
    expect(fake.findLinesAround).toHaveBeenCalledWith(LECTURE.id, sunlight.id);
    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.findNearestLectureLines).not.toHaveBeenCalled();
    expect(JSON.parse(fake.complete.mock.calls[0]![0].messages[0]!.content)).toEqual({
      lecture: "Nutrition in Plants",
      lines: [
        { label: "L1", text: "Leaves have tiny pores called stomata." },
        { label: "L2", text: "Air goes in and out through them." },
        { label: "L3", text: "Sunlight gives plants energy." },
        { label: "L4", text: "Chlorophyll catches the sunlight." },
      ],
      askingAbout: "L2",
      question: "Explain it more simply",
      earlier: { question: "Why do leaves need pores?", answer: "Stomata regulate gas exchange." },
    });
    expect(fake.complete.mock.calls[0]![0].instructions).toContain("different example");
    expect(outcome).toMatchObject({
      ok: true,
      question: {
        followUpOf: PARENT_ID,
        contextLine: { id: gases.id },
        citedLine: { id: gases.id },
        answer: "Leaves breathe through tiny holes.",
      },
    });
    expect(fake.saveLectureQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ parentQuestionId: PARENT_ID, contextLineId: gases.id, citedLineId: gases.id }),
    );
  });

  it("accepts the parent's own context line in the request", async () => {
    const fake = fakeDependencies();
    const gases = line(2, 45_000, "Air goes in and out through them.");
    fake.findParentQuestion.mockResolvedValue({
      id: PARENT_ID,
      text: "Through what?",
      answer: "Through the stomata.",
      contextLineId: gases.id,
      citedLineId: gases.id,
    });
    fake.findLinesAround.mockResolvedValue([gases]);
    fake.complete.mockResolvedValue(completion({ answer: "Air moves through tiny holes.", line: "L1" }));

    const outcome = await askAboutLecture(fake.deps, question({ followUpOf: PARENT_ID, contextLineId: gases.id }));

    expect(outcome).toMatchObject({ ok: true, question: { followUpOf: PARENT_ID, contextLine: { id: gases.id } } });
  });

  it("refuses a context line other than the parent's before spending any quota", async () => {
    const fake = fakeDependencies();
    fake.findParentQuestion.mockResolvedValue({
      id: PARENT_ID,
      text: "Through what?",
      answer: "Through the stomata.",
      contextLineId: "aaaaaaaa-0000-4000-8000-000000000002",
      citedLineId: null,
    });

    const outcome = await askAboutLecture(
      fake.deps,
      question({ followUpOf: PARENT_ID, contextLineId: "aaaaaaaa-0000-4000-8000-000000000009" }),
    );

    expect(outcome).toEqual({ ok: false, failure: { reason: "follow_up_context_changed" } });
    expect(fake.complete).not.toHaveBeenCalled();
    expect(fake.saveLectureQuestion).not.toHaveBeenCalled();
  });

  it("refuses a parent that is not the student's own question on this lecture before spending any quota", async () => {
    const fake = fakeDependencies();
    fake.findParentQuestion.mockResolvedValue(null);

    const outcome = await askAboutLecture(fake.deps, question({ followUpOf: PARENT_ID }));

    expect(outcome).toEqual({ ok: false, failure: { reason: "parent_question_not_found" } });
    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.complete).not.toHaveBeenCalled();
    expect(fake.saveLectureQuestion).not.toHaveBeenCalled();
  });

  it("abstains without asking the model when the parent has no lines to explain from", async () => {
    const fake = fakeDependencies();
    fake.findParentQuestion.mockResolvedValue({
      id: PARENT_ID,
      text: "What is a black hole?",
      answer: null,
      contextLineId: null,
      citedLineId: null,
    });

    const outcome = await askAboutLecture(fake.deps, question({ followUpOf: PARENT_ID }));

    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.complete).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({
      ok: true,
      question: { followUpOf: PARENT_ID, citedLine: null, abstainReason: "no_match", answer: NO_MATCH_EN },
    });
  });
});
