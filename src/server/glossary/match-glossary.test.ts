import { describe, expect, it } from "vitest";
import { correctTranscript, phoneticKey, selectKeyTerms, similarity } from "./match-glossary";

const chemistryGlossary = [
  "Le Chatelier",
  "van 't Hoff factor",
  "Bernoulli's principle",
  "Leclanche cell",
  "photosynthesis",
  "catalyst",
  "equilibrium",
  "electrolysis",
  "convection",
  "refraction",
  "chemical equation",
  "Avogadro's number",
  "mitochondria",
];

describe("correctTranscript", () => {
  it("corrects a name speech-to-text split into common words", () => {
    expect(correctTranscript("what is lee chat liar principle", chemistryGlossary)).toEqual({
      correctedText: "what is Le Chatelier principle",
      ambiguity: null,
    });
  });

  it("restores the spacing and apostrophe of a multi-word term", () => {
    expect(correctTranscript("explain vant hoff factor please", chemistryGlossary).correctedText).toBe(
      "explain van 't Hoff factor please",
    );
  });

  it("corrects a misspelt name inside a Hinglish question", () => {
    expect(correctTranscript("bernoli principle kya hai", chemistryGlossary).correctedText).toBe(
      "Bernoulli's principle kya hai",
    );
  });

  it("corrects a single word split in two", () => {
    expect(correctTranscript("mito kondria is the powerhouse", chemistryGlossary).correctedText).toBe(
      "mitochondria is the powerhouse",
    );
  });

  it("adds a possessive the glossary spells", () => {
    expect(correctTranscript("avogadro number ka value kya hai", chemistryGlossary).correctedText).toBe(
      "Avogadro's number ka value kya hai",
    );
  });

  it("corrects every term in one question", () => {
    expect(correctTranscript("lee chat liar and vant hoff factor", chemistryGlossary).correctedText).toBe(
      "Le Chatelier and van 't Hoff factor",
    );
  });

  it("keeps the text around a correction, including punctuation", () => {
    expect(correctTranscript("Sir, what is lee chat liar? I missed it.", chemistryGlossary).correctedText).toBe(
      "Sir, what is Le Chatelier? I missed it.",
    );
  });

  it.each([
    "What is the difference between speed and velocity?",
    "How does pressure change the reaction?",
    "I didn't understand the last part of the class.",
    "Can you tell me about the chapter again?",
    "Let's talk later about the chapter.",
    "My mother said the cat is late.",
    "The clan she cell was dark.",
    "Why do we need a catalyst in this reaction?",
    "Why are catalysts used?",
    "Why are electrolytes conductive?",
    "What is an electrolyte?",
    "Conduction in metals",
    "Reflection of light",
    "Balance the chemical reaction",
    "photosynthesis kaise hota hai plants mein",
    "teacher ne bola tha ki equilibrium shift hota hai",
    "ye kya hota hai samjhao na",
    "mujhe samajh nahi aaya, phir se batao",
    "le chatelier",
    "प्रकाश संश्लेषण क्या है",
    "ली शातेलिए का नियम क्या है",
    "இது என்ன",
  ])("leaves %j unchanged", (heard) => {
    expect(correctTranscript(heard, chemistryGlossary)).toEqual({ correctedText: heard, ambiguity: null });
  });

  it("leaves a question unchanged when the class has no glossary", () => {
    expect(correctTranscript("what is lee chat liar principle", [])).toEqual({
      correctedText: "what is lee chat liar principle",
      ambiguity: null,
    });
  });

  it("never matches across Indic script", () => {
    expect(correctTranscript("lee शातेलिए chat liar", chemistryGlossary).correctedText).toBe("lee शातेलिए chat liar");
  });

  it("ignores terms too short to compare by sound", () => {
    expect(correctTranscript("what is a mol", ["mole", "pH", "Ohm"]).correctedText).toBe("what is a mol");
  });

  it("asks instead of guessing when two terms sound about equally close", () => {
    expect(correctTranscript("alkines kya hai", ["alkanes", "alkenes"])).toEqual({
      correctedText: "alkines kya hai",
      ambiguity: { heard: "alkines", candidates: ["alkanes", "alkenes"] },
    });
  });

  it("does not treat a term and a longer term containing it as rivals", () => {
    expect(correctTranscript("lee chat liar principle", ["Le Chatelier", "Le Chatelier's principle"])).toEqual({
      correctedText: "Le Chatelier's principle",
      ambiguity: null,
    });
  });
});

describe("phoneticKey", () => {
  it("gives a name and its split mishearing the same key", () => {
    expect(phoneticKey("lechatelier")).toBe(phoneticKey("leechatliar"));
  });

  it("merges v and w, and hears z as j", () => {
    expect(phoneticKey("watt")).toBe(phoneticKey("vat"));
    expect(phoneticKey("zinc")).toBe(phoneticKey("jink"));
  });

  it("tells soft c from hard c", () => {
    expect(phoneticKey("cell")).toBe("sl");
    expect(phoneticKey("cat")).toBe("kt");
  });
});

describe("similarity", () => {
  it("counts a swap of neighbouring letters as one edit", () => {
    expect(similarity("form", "from")).toBe(0.75);
  });

  it("is 1 for equal strings and 0 for nothing in common", () => {
    expect(similarity("ohm", "ohm")).toBe(1);
    expect(similarity("abc", "xyz")).toBe(0);
  });
});

describe("selectKeyTerms", () => {
  it("keeps the newest terms first and drops repeats in any case", () => {
    expect(selectKeyTerms(["Le Chatelier", "catalyst", "le chatelier", "Catalyst", "enthalpy"])).toEqual([
      "Le Chatelier",
      "catalyst",
      "enthalpy",
    ]);
  });

  it("stops at the term limit", () => {
    expect(selectKeyTerms(["a1", "b2", "c3", "d4"], { maxTerms: 2, maxChars: 1000 })).toEqual(["a1", "b2"]);
  });

  it("skips a term that would go over the character limit but keeps shorter ones after it", () => {
    expect(selectKeyTerms(["entropy", "van 't Hoff factor", "pH"], { maxTerms: 50, maxChars: 10 })).toEqual([
      "entropy",
      "pH",
    ]);
  });

  it("caps a large glossary at 50 terms and 1,000 characters by default", () => {
    const terms = Array.from({ length: 80 }, (_, index) => `term number ${index}`);

    const selected = selectKeyTerms(terms);

    expect(selected.length).toBe(50);
    expect(selected.join("").length).toBeLessThanOrEqual(1000);
    expect(selected[0]).toBe("term number 0");
  });

  it("keeps the character cap when it binds before the term cap", () => {
    const terms = Array.from({ length: 50 }, (_, index) => `a rather long glossary term ${index}`);

    expect(selectKeyTerms(terms).join("").length).toBeLessThanOrEqual(1000);
    expect(selectKeyTerms(terms).length).toBeLessThan(50);
  });
});
