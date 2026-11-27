import { describe, expect, it } from "vitest";
import { transcriptionOf } from "./upload-segment";

describe("transcriptionOf", () => {
  it("keeps the trimmed text of a transcript", () => {
    const result = { ok: true as const, value: { text: "  Pressure shifts it. ", words: [], detectedLanguages: ["en"] } };

    expect(transcriptionOf(result)).toEqual({ transcription: "transcribed", text: "Pressure shifts it." });
  });

  it("records a missing key with empty text", () => {
    const result = { ok: false as const, reason: "key_not_set" as const, missing: ["DEEPGRAM_API_KEY"] };

    expect(transcriptionOf(result)).toEqual({ transcription: "key_not_set", text: "" });
  });

  it("records a provider error as failed with empty text", () => {
    const result = { ok: false as const, reason: "provider_error" as const, message: "HTTP 500" };

    expect(transcriptionOf(result)).toEqual({ transcription: "failed", text: "" });
  });
});
