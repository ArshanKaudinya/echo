import { describe, expect, it, vi } from "vitest";
import type { AdapterResult, Completion, CompletionRequest } from "@/contracts/adapters";
import type { Faq } from "@/contracts/faqs";
import { draftLectureFaqs, type DraftFaqsDependencies, type FaqDraft, type FaqDraftMaterial } from "./draft-faqs";

const LECTURE_ID = "55555555-5555-4555-8555-555555555555";

function completion(body: unknown): AdapterResult<Completion> {
  return { ok: true, value: { text: JSON.stringify(body) } };
}

function fakeDependencies(material: FaqDraftMaterial) {
  const complete = vi.fn<(request: CompletionRequest) => Promise<AdapterResult<Completion>>>(async () =>
    completion({ faqs: [] }),
  );
  const replaceDrafts = vi.fn<(lectureId: string, drafts: readonly FaqDraft[]) => Promise<Faq[]>>(async () => []);
  const deps: DraftFaqsDependencies = {
    languageModel: { complete },
    loadMaterial: async () => material,
    replaceDrafts,
  };
  return { deps, complete, replaceDrafts };
}

const twoDoubts: FaqDraftMaterial = {
  questions: [
    { text: "Why does pressure shift equilibrium?", answer: "To fewer gas moles.", questionCount: 2, weight: 5 },
    { text: "What does a catalyst do?", answer: null, questionCount: 1, weight: 1 },
  ],
  segmentTexts: ["Pressure shifts the equilibrium towards fewer moles of gas."],
  approvedQuestions: ["What is Le Chatelier's principle?"],
};

describe("draftLectureFaqs", () => {
  it("refuses to draft from fewer than two student questions without calling the model", async () => {
    const fake = fakeDependencies({
      questions: [{ text: "What does a catalyst do?", answer: null, questionCount: 1, weight: 3 }],
      segmentTexts: [],
      approvedQuestions: [],
    });

    const outcome = await draftLectureFaqs(fake.deps, LECTURE_ID);

    expect(outcome).toEqual({ ok: false, reason: "too_few_questions" });
    expect(fake.complete).not.toHaveBeenCalled();
    expect(fake.replaceDrafts).not.toHaveBeenCalled();
  });

  it("drafts from one question asked twice", async () => {
    const fake = fakeDependencies({
      questions: [{ text: "What does a catalyst do?", answer: "Speeds it up.", questionCount: 2, weight: 2 }],
      segmentTexts: [],
      approvedQuestions: [],
    });

    const outcome = await draftLectureFaqs(fake.deps, LECTURE_ID);

    expect(outcome.ok).toBe(true);
    expect(fake.complete).toHaveBeenCalledOnce();
  });

  it("labels the questions and sends them with the segments and approved FAQs under an output cap", async () => {
    const fake = fakeDependencies(twoDoubts);

    await draftLectureFaqs(fake.deps, LECTURE_ID);
    const request = fake.complete.mock.calls[0]![0];

    expect(JSON.parse(request.messages[0]!.content)).toEqual({
      questions: [
        { label: "Q1", question: "Why does pressure shift equilibrium?", askedBy: 5, answerGiven: "To fewer gas moles." },
        { label: "Q2", question: "What does a catalyst do?", askedBy: 1, answerGiven: null },
      ],
      segments: ["Pressure shifts the equilibrium towards fewer moles of gas."],
      alreadyApproved: ["What is Le Chatelier's principle?"],
    });
    expect(request.maxOutputTokens).toBeGreaterThan(0);
    expect(request.jsonSchema).toMatchObject({
      properties: { faqs: { items: { properties: { sources: { items: { enum: ["Q1", "Q2"] } } } } } },
    });
  });

  it("counts an FAQ as asked by the sum of its source questions' weights", async () => {
    const fake = fakeDependencies(twoDoubts);
    fake.complete.mockResolvedValue(
      completion({
        faqs: [{ question: " Why does pressure matter? ", answer: " It shifts to fewer moles. ", sources: ["Q1", "Q2", "Q1"] }],
      }),
    );

    await draftLectureFaqs(fake.deps, LECTURE_ID);

    expect(fake.replaceDrafts).toHaveBeenCalledExactlyOnceWith(LECTURE_ID, [
      { question: "Why does pressure matter?", answer: "It shifts to fewer moles.", askedCount: 6 },
    ]);
  });

  it("drops unknown labels, and drafts that cite no known question", async () => {
    const fake = fakeDependencies(twoDoubts);
    fake.complete.mockResolvedValue(
      completion({
        faqs: [
          { question: "What does a catalyst do?", answer: "It speeds up both directions.", sources: ["Q2", "Q9"] },
          { question: "Invented question?", answer: "Invented answer.", sources: ["Q7"] },
        ],
      }),
    );

    await draftLectureFaqs(fake.deps, LECTURE_ID);

    expect(fake.replaceDrafts).toHaveBeenCalledExactlyOnceWith(LECTURE_ID, [
      { question: "What does a catalyst do?", answer: "It speeds up both directions.", askedCount: 1 },
    ]);
  });

  it("keeps at most five drafts, the most asked", async () => {
    const fake = fakeDependencies(twoDoubts);
    const rarelyAsked = Array.from({ length: 5 }, (_, index) => ({
      question: `Catalyst question ${index}?`,
      answer: "A catalyst speeds up both directions.",
      sources: ["Q2"],
    }));
    const mostAsked = { question: "Why does pressure matter?", answer: "Fewer moles.", sources: ["Q1"] };
    fake.complete.mockResolvedValue(completion({ faqs: [...rarelyAsked, mostAsked] }));

    await draftLectureFaqs(fake.deps, LECTURE_ID);
    const drafts = fake.replaceDrafts.mock.calls[0]![1];

    expect(drafts).toHaveLength(5);
    expect(drafts[0]).toEqual({ question: "Why does pressure matter?", answer: "Fewer moles.", askedCount: 5 });
  });

  it("reports malformed model output as a provider error and keeps the existing drafts", async () => {
    const fake = fakeDependencies(twoDoubts);
    fake.complete.mockResolvedValue({ ok: true, value: { text: "Here are your FAQs!" } });

    const outcome = await draftLectureFaqs(fake.deps, LECTURE_ID);

    expect(outcome).toMatchObject({ ok: false, reason: "provider_error" });
    expect(fake.replaceDrafts).not.toHaveBeenCalled();
  });

  it("passes on a missing language-model key", async () => {
    const fake = fakeDependencies(twoDoubts);
    fake.complete.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });

    const outcome = await draftLectureFaqs(fake.deps, LECTURE_ID);

    expect(outcome).toEqual({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });
    expect(fake.replaceDrafts).not.toHaveBeenCalled();
  });
});
