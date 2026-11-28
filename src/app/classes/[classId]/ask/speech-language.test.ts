import { describe, expect, it } from "vitest";
import { pickVoice, speechLanguageOf, speechTagOf } from "./speech-language";

describe("speechLanguageOf", () => {
  it("picks the language of each Indian script", () => {
    expect(speechLanguageOf("दबाव बढ़ने पर संतुलन बदलता है", null)).toBe("hi");
    expect(speechLanguageOf("চাপ বাড়লে সাম্যাবস্থা বদলায়", null)).toBe("bn");
    expect(speechLanguageOf("அழுத்தம் அதிகரித்தால்", null)).toBe("ta");
    expect(speechLanguageOf("ఒత్తిడి పెరిగితే", null)).toBe("te");
    expect(speechLanguageOf("ಒತ್ತಡ ಹೆಚ್ಚಾದರೆ", null)).toBe("kn");
    expect(speechLanguageOf("દબાણ વધે તો", null)).toBe("gu");
  });

  it("reads Devanagari as Marathi for a student whose home language is Marathi", () => {
    expect(speechLanguageOf("दाब वाढल्यावर समतोल बदलतो", "mr")).toBe("mr");
  });

  it("reads Devanagari as Hindi when the home language is written in another script", () => {
    expect(speechLanguageOf("दबाव बढ़ने पर संतुलन बदलता है", "ta")).toBe("hi");
  });

  it("does not let the home language override the script the answer is written in", () => {
    expect(speechLanguageOf("அழுத்தம் அதிகரித்தால்", "hi")).toBe("ta");
  });

  it("uses English for Latin-script text, including Hinglish, whatever the home language", () => {
    expect(speechLanguageOf("Pressure badhane se equilibrium shift hota hai.", "hi")).toBe("en");
    expect(speechLanguageOf("Pressure shifts equilibrium.", null)).toBe("en");
  });

  it("uses the Indian script even when English technical terms are mixed in", () => {
    expect(speechLanguageOf("Equilibrium तब shift होता है जब pressure बढ़ता है", null)).toBe("hi");
  });

  it("uses English for empty text", () => {
    expect(speechLanguageOf("", "bn")).toBe("en");
  });
});

describe("speechTagOf", () => {
  it("speaks every language in its Indian variant", () => {
    expect(speechTagOf("en")).toBe("en-IN");
    expect(speechTagOf("ta")).toBe("ta-IN");
  });
});

describe("pickVoice", () => {
  it("prefers a voice with the exact language", () => {
    const voices = [{ lang: "hi-US" }, { lang: "hi-IN" }, { lang: "en-IN" }];

    expect(pickVoice(voices, "hi-IN")).toEqual({ lang: "hi-IN" });
  });

  it("matches Android's underscore tags", () => {
    const voices = [{ lang: "en_US" }, { lang: "ta_IN" }];

    expect(pickVoice(voices, "ta-IN")).toEqual({ lang: "ta_IN" });
  });

  it("falls back to a voice with the same primary language", () => {
    const voices = [{ lang: "en-US" }, { lang: "en-GB" }];

    expect(pickVoice(voices, "en-IN")).toEqual({ lang: "en-US" });
  });

  it("returns null when no voice shares the language", () => {
    expect(pickVoice([{ lang: "en-US" }], "kn-IN")).toBeNull();
    expect(pickVoice([], "en-IN")).toBeNull();
  });
});
