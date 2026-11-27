import { describe, expect, it } from "vitest";
import { pickVoice, speechLanguageOf } from "./speech-language";

describe("speechLanguageOf", () => {
  it("picks the language of each Indian script", () => {
    expect(speechLanguageOf("दबाव बढ़ने पर संतुलन बदलता है")).toBe("hi-IN");
    expect(speechLanguageOf("চাপ বাড়লে সাম্যাবস্থা বদলায়")).toBe("bn-IN");
    expect(speechLanguageOf("அழுத்தம் அதிகரித்தால்")).toBe("ta-IN");
    expect(speechLanguageOf("ఒత్తిడి పెరిగితే")).toBe("te-IN");
    expect(speechLanguageOf("ಒತ್ತಡ ಹೆಚ್ಚಾದರೆ")).toBe("kn-IN");
    expect(speechLanguageOf("દબાણ વધે તો")).toBe("gu-IN");
  });

  it("uses English (India) for Latin-script text, including Hinglish", () => {
    expect(speechLanguageOf("Pressure badhane se equilibrium shift hota hai.")).toBe("en-IN");
  });

  it("uses the Indian script even when English technical terms are mixed in", () => {
    expect(speechLanguageOf("Equilibrium तब shift होता है जब pressure बढ़ता है")).toBe("hi-IN");
  });

  it("uses English (India) for empty text", () => {
    expect(speechLanguageOf("")).toBe("en-IN");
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

  it("returns null so the browser default speaks when no voice shares the language", () => {
    expect(pickVoice([{ lang: "en-US" }], "kn-IN")).toBeNull();
    expect(pickVoice([], "en-IN")).toBeNull();
  });
});
