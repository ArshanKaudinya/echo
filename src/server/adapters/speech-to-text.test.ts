import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdapterResult, SpeechToText, Transcript } from "@/contracts/adapters";
import { speechToTextInOrder } from "./speech-to-text";

const audio = { bytes: new Uint8Array([1, 2, 3]), contentType: "audio/webm" };

const heard: AdapterResult<Transcript> = {
  ok: true,
  value: {
    text: "Chlorophyll is green.",
    words: [{ text: "Chlorophyll", startMs: 0, endMs: 600 }],
  },
};

function provider(configured: boolean, result: AdapterResult<Transcript>) {
  const transcribe = vi.fn<SpeechToText["transcribe"]>().mockResolvedValue(result);
  return {
    speechToText: { isConfigured: () => configured, transcribe },
    transcribe,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("speechToTextInOrder", () => {
  it("uses the first provider with a key and never calls the next when it succeeds", async () => {
    const sarvam = provider(true, heard);
    const deepgram = provider(true, heard);

    const result = await speechToTextInOrder([
      {
        name: "Sarvam",
        keyEnv: "SARVAM_API_KEY",
        speechToText: sarvam.speechToText,
      },
      {
        name: "Deepgram",
        keyEnv: "DEEPGRAM_API_KEY",
        speechToText: deepgram.speechToText,
      },
    ]).transcribe(audio, { keyTerms: ["chlorophyll"] });

    expect(result).toBe(heard);
    expect(sarvam.transcribe).toHaveBeenCalledWith(audio, {
      keyTerms: ["chlorophyll"],
    });
    expect(deepgram.transcribe).not.toHaveBeenCalled();
  });

  it("tries the next configured provider with the same audio when the first fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const sarvam = provider(true, {
      ok: false,
      reason: "provider_error",
      message: "Sarvam HTTP 400: too long",
    });
    const deepgram = provider(true, heard);

    const result = await speechToTextInOrder([
      {
        name: "Sarvam",
        keyEnv: "SARVAM_API_KEY",
        speechToText: sarvam.speechToText,
      },
      {
        name: "Deepgram",
        keyEnv: "DEEPGRAM_API_KEY",
        speechToText: deepgram.speechToText,
      },
    ]).transcribe(audio);

    expect(result).toBe(heard);
    expect(deepgram.transcribe).toHaveBeenCalledWith(audio, undefined);
  });

  it("skips a provider without a key", async () => {
    const sarvam = provider(false, {
      ok: false,
      reason: "key_not_set",
      missing: ["SARVAM_API_KEY"],
    });
    const deepgram = provider(true, heard);

    const result = await speechToTextInOrder([
      {
        name: "Sarvam",
        keyEnv: "SARVAM_API_KEY",
        speechToText: sarvam.speechToText,
      },
      {
        name: "Deepgram",
        keyEnv: "DEEPGRAM_API_KEY",
        speechToText: deepgram.speechToText,
      },
    ]).transcribe(audio);

    expect(result).toBe(heard);
    expect(sarvam.transcribe).not.toHaveBeenCalled();
  });

  it("names every key that would work when none is set", async () => {
    const speechToText = speechToTextInOrder([
      {
        name: "Sarvam",
        keyEnv: "SARVAM_API_KEY",
        speechToText: provider(false, heard).speechToText,
      },
      {
        name: "Deepgram",
        keyEnv: "DEEPGRAM_API_KEY",
        speechToText: provider(false, heard).speechToText,
      },
    ]);

    expect(speechToText.isConfigured()).toBe(false);
    await expect(speechToText.transcribe(audio)).resolves.toEqual({
      ok: false,
      reason: "key_not_set",
      missing: ["SARVAM_API_KEY", "DEEPGRAM_API_KEY"],
    });
  });

  it("reports every provider's failure when all of them fail", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const speechToText = speechToTextInOrder([
      {
        name: "Sarvam",
        keyEnv: "SARVAM_API_KEY",
        speechToText: provider(true, {
          ok: false,
          reason: "provider_error",
          message: "Sarvam HTTP 503.",
        }).speechToText,
      },
      {
        name: "Deepgram",
        keyEnv: "DEEPGRAM_API_KEY",
        speechToText: provider(true, {
          ok: false,
          reason: "provider_error",
          message: "Deepgram timed out.",
        }).speechToText,
      },
    ]);

    await expect(speechToText.transcribe(audio)).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "Sarvam HTTP 503. Then: Deepgram timed out.",
    });
  });
});
