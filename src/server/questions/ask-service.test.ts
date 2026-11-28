import { describe, expect, it, vi } from "vitest";
import type { AdapterResult, Completion, CompletionRequest } from "@/contracts/adapters";
import { answerFromTextbook, askQuestion, type AskDependencies } from "./ask-service";
import type { LoggedQuestion, QuestionLogEntry } from "./question-log";
import type { RetrievedSegment } from "./retrieval";
import type { RelevantTeacherAnswer } from "./teacher-answers";

const CLASS_ID = "11111111-1111-4111-8111-111111111111";
const STUDENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_STUDENT_ID = "33333333-3333-4333-8333-333333333333";
const LOGGED_QUESTION_ID = "44444444-4444-4444-8444-444444444444";
const QUERY_EMBEDDING = [0.1, 0.2];

function reference(segmentId: string) {
  return {
    segmentId,
    lectureId: "55555555-5555-4555-8555-555555555555",
    lectureTopic: "Le Chatelier's Principle",
    lectureStartedAt: "2026-11-10T09:00:00.000Z",
    startMs: 90_000,
    audioUrl: `/api/audio/lectures/x/${segmentId}.webm`,
  };
}

function retrievedSegment(segmentId: string, text: string): RetrievedSegment {
  return { reference: reference(segmentId), text };
}

function teacherAnswer(answer: string, citedSegmentIds: readonly string[] = []): RelevantTeacherAnswer {
  return { question: "Pressure badhane se kya hota hai?", answer, references: citedSegmentIds.map(reference) };
}

function completion(body: unknown): AdapterResult<Completion> {
  return { ok: true, value: { text: JSON.stringify(body) } };
}

function fakeDependencies() {
  const embed = vi.fn<AskDependencies["embeddings"]["embed"]>(async () => ({ ok: true, value: [QUERY_EMBEDDING] }));
  const complete = vi.fn<(request: CompletionRequest) => Promise<AdapterResult<Completion>>>(async () =>
    completion({ answer: "NONE", segments: [], teacherAnswers: [] }),
  );
  const findNearestSegments = vi.fn<AskDependencies["findNearestSegments"]>(async () => []);
  const findRelevantTeacherAnswers = vi.fn<AskDependencies["findRelevantTeacherAnswers"]>(async () => []);
  const findQuestionThread = vi.fn<AskDependencies["findQuestionThread"]>(async () => []);
  const logQuestion = vi.fn<(entry: QuestionLogEntry) => Promise<string>>(async () => LOGGED_QUESTION_ID);
  const saveTextbookAnswer = vi.fn<AskDependencies["saveTextbookAnswer"]>(async (_id, answer) => answer);
  const deps: AskDependencies = {
    embeddings: { embed },
    languageModel: { complete },
    findNearestSegments,
    findRelevantTeacherAnswers,
    findQuestionThread,
    logQuestion,
    saveTextbookAnswer,
  };
  return {
    deps,
    embed,
    complete,
    findNearestSegments,
    findRelevantTeacherAnswers,
    findQuestionThread,
    logQuestion,
    saveTextbookAnswer,
  };
}

function loggedQuestion(fields: Partial<LoggedQuestion> & Pick<LoggedQuestion, "id" | "finalText">): LoggedQuestion {
  return {
    classId: CLASS_ID,
    studentId: STUDENT_ID,
    parentQuestionId: null,
    followUpKind: null,
    embedding: null,
    answer: null,
    notCovered: false,
    ...fields,
  };
}

describe("askQuestion", () => {
  it("answers from class with the segments the model used and logs them", async () => {
    const fake = fakeDependencies();
    const pressure = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Pressure shifts equilibrium.");
    const moles = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000002", "Count the gas moles.");
    const catalyst = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000003", "Catalysts change nothing.");
    fake.findNearestSegments.mockResolvedValue([pressure, moles, catalyst]);
    fake.complete.mockResolvedValue(completion({ answer: "It shifts to fewer gas moles.", segments: ["S2", "S1"], teacherAnswers: [] }));

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "pressure badhane se kya hota hai",
      finalText: "Pressure badhane se kya hota hai?",
      followUp: null,
    });

    expect(outcome).toEqual({
      ok: true,
      response: {
        questionId: LOGGED_QUESTION_ID,
        answer: {
          kind: "from_class",
          text: "It shifts to fewer gas moles.",
          references: [moles.reference, pressure.reference],
          checkedByTeacher: false,
        },
      },
    });
    expect(fake.embed).toHaveBeenCalledWith(["Pressure badhane se kya hota hai?"], "query");
    expect(fake.findNearestSegments).toHaveBeenCalledWith(CLASS_ID, QUERY_EMBEDDING);
    expect(fake.findRelevantTeacherAnswers).toHaveBeenCalledWith(CLASS_ID, QUERY_EMBEDDING);
    expect(fake.complete).toHaveBeenCalledTimes(1);
    const request = fake.complete.mock.calls[0]![0];
    expect(request.messages).toHaveLength(1);
    expect(JSON.parse(request.messages[0]!.content)).toMatchObject({
      segments: [
        { label: "S1", text: "Pressure shifts equilibrium." },
        { label: "S2", text: "Count the gas moles." },
        { label: "S3", text: "Catalysts change nothing." },
      ],
      teacherAnswers: [],
      question: "Pressure badhane se kya hota hai?",
    });
    expect(fake.logQuestion).toHaveBeenCalledWith({
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      parentQuestionId: null,
      followUpKind: null,
      embedding: QUERY_EMBEDDING,
      heardText: "pressure badhane se kya hota hai",
      finalText: "Pressure badhane se kya hota hai?",
      answer: "It shifts to fewer gas moles.",
      notCovered: false,
      segmentIds: [moles.reference.segmentId, pressure.reference.segmentId],
    });
  });

  it("returns not covered and logs it when the model answers NONE", async () => {
    const fake = fakeDependencies();
    fake.findNearestSegments.mockResolvedValue([retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Optics.")]);
    fake.complete.mockResolvedValue(completion({ answer: "NONE", segments: [], teacherAnswers: [] }));

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What is a black hole?",
      followUp: null,
    });

    expect(outcome).toEqual({ ok: true, response: { questionId: LOGGED_QUESTION_ID, answer: { kind: "not_covered" } } });
    expect(fake.logQuestion).toHaveBeenCalledWith({
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      parentQuestionId: null,
      followUpKind: null,
      embedding: QUERY_EMBEDDING,
      heardText: "",
      finalText: "What is a black hole?",
      answer: null,
      notCovered: true,
      segmentIds: [],
    });
  });

  it("returns not covered without calling the model when neither a segment nor a teacher's answer is found", async () => {
    const fake = fakeDependencies();
    fake.findNearestSegments.mockResolvedValue([]);
    fake.findRelevantTeacherAnswers.mockResolvedValue([]);

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What is a black hole?",
      followUp: null,
    });

    expect(outcome).toEqual({ ok: true, response: { questionId: LOGGED_QUESTION_ID, answer: { kind: "not_covered" } } });
    expect(fake.complete).not.toHaveBeenCalled();
    expect(fake.logQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ answer: null, notCovered: true, embedding: QUERY_EMBEDDING }),
    );
  });

  it("answers from the teacher alone when the model uses only a teacher's answer", async () => {
    const fake = fakeDependencies();
    fake.findNearestSegments.mockResolvedValue([retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Optics.")]);
    fake.findRelevantTeacherAnswers.mockResolvedValue([teacherAnswer("Equilibrium moves to fewer gas moles.")]);
    fake.complete.mockResolvedValue(
      completion({ answer: "It moves to the side with fewer gas moles.", segments: [], teacherAnswers: ["T1"] }),
    );

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Pressure badhane par equilibrium kidhar jaata hai?",
      followUp: null,
    });

    expect(outcome).toEqual({
      ok: true,
      response: {
        questionId: LOGGED_QUESTION_ID,
        answer: { kind: "from_teacher", text: "It moves to the side with fewer gas moles." },
      },
    });
    expect(JSON.parse(fake.complete.mock.calls[0]![0].messages[0]!.content)).toMatchObject({
      teacherAnswers: [
        { label: "T1", question: "Pressure badhane se kya hota hai?", answer: "Equilibrium moves to fewer gas moles." },
      ],
    });
    expect(fake.logQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: "It moves to the side with fewer gas moles.",
        notCovered: false,
        segmentIds: [],
        embedding: QUERY_EMBEDDING,
      }),
    );
  });

  it("asks the model with only teacher's answers when no segment is retrieved", async () => {
    const fake = fakeDependencies();
    fake.findNearestSegments.mockResolvedValue([]);
    fake.findRelevantTeacherAnswers.mockResolvedValue([teacherAnswer("Photosynthesis needs sunlight.")]);
    fake.complete.mockResolvedValue(
      completion({ answer: "Plants use sunlight to make food.", segments: [], teacherAnswers: ["T1"] }),
    );

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Photosynthesis kaise hota hai?",
      followUp: null,
    });

    expect(outcome).toMatchObject({ ok: true, response: { answer: { kind: "from_teacher" } } });
    expect(fake.complete).toHaveBeenCalledTimes(1);
  });

  it("marks a class answer checked by the teacher when it also uses a teacher's answer, citing segments first", async () => {
    const fake = fakeDependencies();
    const pressure = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Pressure shifts equilibrium.");
    fake.findNearestSegments.mockResolvedValue([pressure]);
    fake.findRelevantTeacherAnswers.mockResolvedValue([
      teacherAnswer("Fewer gas moles win.", ["bbbbbbbb-0000-4000-8000-000000000009"]),
    ]);
    fake.complete.mockResolvedValue(
      completion({ answer: "It shifts to fewer gas moles.", segments: ["S1"], teacherAnswers: ["T1"] }),
    );

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What does pressure do to equilibrium?",
      followUp: null,
    });

    expect(outcome).toEqual({
      ok: true,
      response: {
        questionId: LOGGED_QUESTION_ID,
        answer: {
          kind: "from_class",
          text: "It shifts to fewer gas moles.",
          references: [pressure.reference, reference("bbbbbbbb-0000-4000-8000-000000000009")],
          checkedByTeacher: true,
        },
      },
    });
    expect(fake.logQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        segmentIds: ["aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000009"],
      }),
    );
  });

  it("caps references at two, dropping a teacher's citation already cited as a segment", async () => {
    const fake = fakeDependencies();
    const pressure = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Pressure shifts equilibrium.");
    const moles = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000002", "Count the gas moles.");
    const catalyst = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000003", "Catalysts change nothing.");
    fake.findNearestSegments.mockResolvedValue([pressure, moles, catalyst]);
    fake.findRelevantTeacherAnswers.mockResolvedValue([
      teacherAnswer("Fewer gas moles win.", ["aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000009"]),
    ]);
    fake.complete.mockResolvedValue(
      completion({ answer: "It shifts.", segments: ["S1", "S3", "S2"], teacherAnswers: ["T1"] }),
    );

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What does pressure do?",
      followUp: null,
    });

    expect(outcome).toMatchObject({
      ok: true,
      response: { answer: { kind: "from_class", references: [pressure.reference, catalyst.reference], checkedByTeacher: true } },
    });
  });

  it("keeps a teacher's citation as the second reference when one segment is cited", async () => {
    const fake = fakeDependencies();
    const pressure = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Pressure shifts equilibrium.");
    fake.findNearestSegments.mockResolvedValue([pressure]);
    fake.findRelevantTeacherAnswers.mockResolvedValue([
      teacherAnswer("Fewer gas moles win.", ["aaaaaaaa-0000-4000-8000-000000000001", "bbbbbbbb-0000-4000-8000-000000000009"]),
    ]);
    fake.complete.mockResolvedValue(completion({ answer: "It shifts.", segments: ["S1"], teacherAnswers: ["T1"] }));

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What does pressure do?",
      followUp: null,
    });

    expect(outcome).toMatchObject({
      response: {
        answer: { references: [pressure.reference, reference("bbbbbbbb-0000-4000-8000-000000000009")] },
      },
    });
  });

  it("reports a provider error and logs nothing when the model's JSON is malformed", async () => {
    const fake = fakeDependencies();
    fake.findNearestSegments.mockResolvedValue([retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Optics.")]);
    fake.complete.mockResolvedValue({ ok: true, value: { text: "Sure! It is about light." } });

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What is refraction?",
      followUp: null,
    });

    expect(outcome).toMatchObject({ ok: false, failure: { reason: "provider_error", service: "language_model" } });
    expect(fake.logQuestion).not.toHaveBeenCalled();
  });

  it("reports which key is missing when embeddings are not configured", async () => {
    const fake = fakeDependencies();
    fake.embed.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What is refraction?",
      followUp: null,
    });

    expect(outcome).toEqual({
      ok: false,
      failure: { reason: "key_not_set", service: "embeddings", missing: ["GEMINI_API_KEY"] },
    });
    expect(fake.findNearestSegments).not.toHaveBeenCalled();
    expect(fake.logQuestion).not.toHaveBeenCalled();
  });

  it("reports which key is missing when the language model is not configured", async () => {
    const fake = fakeDependencies();
    fake.findNearestSegments.mockResolvedValue([retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Optics.")]);
    fake.complete.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "What is refraction?",
      followUp: null,
    });

    expect(outcome).toEqual({
      ok: false,
      failure: { reason: "key_not_set", service: "language_model", missing: ["GEMINI_API_KEY"] },
    });
    expect(fake.logQuestion).not.toHaveBeenCalled();
  });

  it("answers a follow-up with the parent question and answer as context, retrieving with the parent's stored embedding", async () => {
    const parent = loggedQuestion({
      id: "66666666-6666-4666-8666-666666666666",
      finalText: "Why does pressure shift equilibrium?",
      embedding: [0.7, 0.3],
      answer: "It moves toward fewer gas moles.",
    });
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([parent]);
    const moles = retrievedSegment("aaaaaaaa-0000-4000-8000-000000000001", "Count the gas moles.");
    fake.findNearestSegments.mockResolvedValue([moles]);
    fake.complete.mockResolvedValue(completion({ answer: "Fewer moles, less push.", segments: ["S1"], teacherAnswers: [] }));

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Explain it more simply",
      followUp: { parentQuestionId: parent.id, kind: "simpler" },
    });

    expect(outcome).toMatchObject({ ok: true, response: { answer: { kind: "from_class", text: "Fewer moles, less push." } } });
    expect(fake.findQuestionThread).toHaveBeenCalledWith(parent.id);
    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.findNearestSegments).toHaveBeenCalledWith(CLASS_ID, [0.7, 0.3]);
    expect(fake.findRelevantTeacherAnswers).toHaveBeenCalledWith(CLASS_ID, [0.7, 0.3]);
    const request = fake.complete.mock.calls[0]![0];
    expect(request.messages.slice(0, 2)).toEqual([
      { role: "user", content: JSON.stringify({ question: "Why does pressure shift equilibrium?" }) },
      { role: "assistant", content: "It moves toward fewer gas moles." },
    ]);
    expect(JSON.parse(request.messages[2]!.content)).toMatchObject({
      followUp: "Explain your previous answer more simply.",
    });
    expect(fake.logQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        parentQuestionId: parent.id,
        followUpKind: "simpler",
        embedding: null,
        heardText: "",
        finalText: "Explain it more simply",
      }),
    );
  });

  it("embeds the root question's text for a follow-up when the root has no stored embedding", async () => {
    const root = loggedQuestion({
      id: "66666666-6666-4666-8666-666666666666",
      finalText: "Why does pressure shift equilibrium?",
      embedding: null,
      answer: "It moves toward fewer gas moles.",
    });
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([root]);

    await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Go deeper",
      followUp: { parentQuestionId: root.id, kind: "deeper" },
    });

    expect(fake.embed).toHaveBeenCalledWith(["Why does pressure shift equilibrium?"], "query");
    expect(fake.findNearestSegments).toHaveBeenCalledWith(CLASS_ID, QUERY_EMBEDDING);
    expect(fake.logQuestion).toHaveBeenCalledWith(expect.objectContaining({ followUpKind: "deeper", embedding: null }));
  });

  it("retrieves a follow-up of a follow-up with the root question's embedding", async () => {
    const root = loggedQuestion({
      id: "66666666-6666-4666-8666-666666666666",
      finalText: "Why does pressure shift equilibrium?",
      embedding: [0.7, 0.3],
      answer: "It moves toward fewer gas moles.",
    });
    const simpler = loggedQuestion({
      id: "77777777-7777-4777-8777-777777777777",
      parentQuestionId: root.id,
      followUpKind: "simpler",
      finalText: "Explain it more simply",
      answer: "Fewer moles, less push.",
    });
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([root, simpler]);

    await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Give me an example",
      followUp: { parentQuestionId: simpler.id, kind: "example" },
    });

    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.findNearestSegments).toHaveBeenCalledWith(CLASS_ID, [0.7, 0.3]);
  });

  it("answers a follow-up of a textbook answer from general knowledge without retrieval", async () => {
    const parent = loggedQuestion({
      id: "66666666-6666-4666-8666-666666666666",
      finalText: "What is a black hole?",
      answer: "A region where gravity traps light.",
      notCovered: true,
    });
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([parent]);
    fake.complete.mockResolvedValue(completion({ answer: "Like a drain that even light falls into." }));

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Give me an example",
      followUp: { parentQuestionId: parent.id, kind: "example" },
    });

    expect(outcome).toEqual({
      ok: true,
      response: {
        questionId: LOGGED_QUESTION_ID,
        answer: { kind: "from_textbook", text: "Like a drain that even light falls into." },
      },
    });
    expect(fake.embed).not.toHaveBeenCalled();
    expect(fake.findNearestSegments).not.toHaveBeenCalled();
    const request = fake.complete.mock.calls[0]![0];
    expect(request.messages).toEqual([
      { role: "user", content: JSON.stringify({ question: "What is a black hole?" }) },
      { role: "assistant", content: "A region where gravity traps light." },
      { role: "user", content: JSON.stringify({ followUp: "Give one concrete example of your previous answer." }) },
    ]);
    expect(fake.logQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        parentQuestionId: parent.id,
        followUpKind: "example",
        embedding: null,
        answer: "Like a drain that even light falls into.",
        notCovered: true,
        segmentIds: [],
      }),
    );
  });

  it("refuses a follow-up of another student's question", async () => {
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([
      loggedQuestion({
        id: "66666666-6666-4666-8666-666666666666",
        studentId: OTHER_STUDENT_ID,
        finalText: "Why?",
        answer: "Because.",
      }),
    ]);

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Go deeper",
      followUp: { parentQuestionId: "66666666-6666-4666-8666-666666666666", kind: "deeper" },
    });

    expect(outcome).toEqual({ ok: false, failure: { reason: "question_not_found" } });
    expect(fake.complete).not.toHaveBeenCalled();
  });

  it("refuses a follow-up of a question asked in another class", async () => {
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([
      loggedQuestion({
        id: "66666666-6666-4666-8666-666666666666",
        classId: "99999999-9999-4999-8999-999999999999",
        finalText: "Why?",
        answer: "Because.",
      }),
    ]);

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Go deeper",
      followUp: { parentQuestionId: "66666666-6666-4666-8666-666666666666", kind: "deeper" },
    });

    expect(outcome).toEqual({ ok: false, failure: { reason: "question_not_found" } });
  });

  it("refuses a follow-up of a question that has no answer", async () => {
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([
      loggedQuestion({ id: "66666666-6666-4666-8666-666666666666", finalText: "What is a black hole?", notCovered: true }),
    ]);

    const outcome = await askQuestion(fake.deps, {
      classId: CLASS_ID,
      studentId: STUDENT_ID,
      heardText: "",
      finalText: "Go deeper",
      followUp: { parentQuestionId: "66666666-6666-4666-8666-666666666666", kind: "deeper" },
    });

    expect(outcome).toEqual({ ok: false, failure: { reason: "nothing_to_follow_up" } });
  });
});

describe("answerFromTextbook", () => {
  it("answers a not-covered question from general knowledge and stores the answer", async () => {
    const question = loggedQuestion({
      id: "66666666-6666-4666-8666-666666666666",
      finalText: "What is a black hole?",
      notCovered: true,
    });
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([question]);
    fake.complete.mockResolvedValue(completion({ answer: "A region where gravity traps light." }));

    const outcome = await answerFromTextbook(fake.deps, { questionId: question.id, studentId: STUDENT_ID });

    expect(outcome).toEqual({
      ok: true,
      response: { questionId: question.id, answer: { kind: "from_textbook", text: "A region where gravity traps light." } },
    });
    const request = fake.complete.mock.calls[0]![0];
    expect(request.instructions).toContain("textbook");
    expect(request.messages).toEqual([{ role: "user", content: JSON.stringify({ question: "What is a black hole?" }) }]);
    expect(fake.saveTextbookAnswer).toHaveBeenCalledWith(question.id, "A region where gravity traps light.");
  });

  it("answers a not-covered follow-up with the earlier conversation as context", async () => {
    const root = loggedQuestion({
      id: "66666666-6666-4666-8666-666666666666",
      finalText: "Why does pressure shift equilibrium?",
      answer: "It moves toward fewer gas moles.",
    });
    const deeper = loggedQuestion({
      id: "77777777-7777-4777-8777-777777777777",
      parentQuestionId: root.id,
      followUpKind: "deeper",
      finalText: "Go deeper",
      notCovered: true,
    });
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([root, deeper]);
    fake.complete.mockResolvedValue(completion({ answer: "Kp depends on partial pressures." }));

    await answerFromTextbook(fake.deps, { questionId: deeper.id, studentId: STUDENT_ID });

    expect(fake.complete.mock.calls[0]![0].messages).toEqual([
      { role: "user", content: JSON.stringify({ question: "Why does pressure shift equilibrium?" }) },
      { role: "assistant", content: "It moves toward fewer gas moles." },
      { role: "user", content: JSON.stringify({ followUp: "Go one level deeper than your previous answer." }) },
    ]);
  });

  it("returns the stored answer instead of asking the model again", async () => {
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([
      loggedQuestion({
        id: "66666666-6666-4666-8666-666666666666",
        finalText: "What is a black hole?",
        answer: "A region where gravity traps light.",
        notCovered: true,
      }),
    ]);

    const outcome = await answerFromTextbook(fake.deps, {
      questionId: "66666666-6666-4666-8666-666666666666",
      studentId: STUDENT_ID,
    });

    expect(outcome).toMatchObject({ ok: true, response: { answer: { text: "A region where gravity traps light." } } });
    expect(fake.complete).not.toHaveBeenCalled();
    expect(fake.saveTextbookAnswer).not.toHaveBeenCalled();
  });

  it("refuses a question that was answered from class", async () => {
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([
      loggedQuestion({ id: "66666666-6666-4666-8666-666666666666", finalText: "Why?", answer: "Because." }),
    ]);

    const outcome = await answerFromTextbook(fake.deps, {
      questionId: "66666666-6666-4666-8666-666666666666",
      studentId: STUDENT_ID,
    });

    expect(outcome).toEqual({ ok: false, failure: { reason: "answered_from_class" } });
  });

  it("refuses another student's question", async () => {
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([
      loggedQuestion({
        id: "66666666-6666-4666-8666-666666666666",
        studentId: OTHER_STUDENT_ID,
        finalText: "What is a black hole?",
        notCovered: true,
      }),
    ]);

    const outcome = await answerFromTextbook(fake.deps, {
      questionId: "66666666-6666-4666-8666-666666666666",
      studentId: STUDENT_ID,
    });

    expect(outcome).toEqual({ ok: false, failure: { reason: "question_not_found" } });
  });

  it("reports which key is missing when the language model is not configured", async () => {
    const fake = fakeDependencies();
    fake.findQuestionThread.mockResolvedValue([
      loggedQuestion({ id: "66666666-6666-4666-8666-666666666666", finalText: "What is a black hole?", notCovered: true }),
    ]);
    fake.complete.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });

    const outcome = await answerFromTextbook(fake.deps, {
      questionId: "66666666-6666-4666-8666-666666666666",
      studentId: STUDENT_ID,
    });

    expect(outcome).toEqual({
      ok: false,
      failure: { reason: "key_not_set", service: "language_model", missing: ["GEMINI_API_KEY"] },
    });
    expect(fake.saveTextbookAnswer).not.toHaveBeenCalled();
  });
});
