import { afterEach, describe, expect, it, vi } from "vitest";
import { createSarvamSpeechToText, sarvamKeyTerms, timedWords } from "@/server/adapters/sarvam";
import { NO_DEADLINE } from "@/server/deadline";

const webmAudio = {
  bytes: new Uint8Array([1, 2, 3]),
  contentType: "audio/webm;codecs=opus",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Sarvam speech-to-text", () => {
  it("reports key_not_set without calling the network when SARVAM_API_KEY is empty", async () => {
    vi.stubEnv("SARVAM_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const speechToText = createSarvamSpeechToText(NO_DEADLINE);

    expect(speechToText.isConfigured()).toBe(false);
    await expect(speechToText.transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "key_not_set",
      missing: ["SARVAM_API_KEY"],
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends the audio to Saaras v4 in codemix mode with word timings and the glossary, and maps words to milliseconds", async () => {
    vi.stubEnv("SARVAM_API_KEY", "sarvam-test-key");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        request_id: "20261130_test",
        transcript: " Photosynthesis मतलब खाना बनाना। ",
        language_code: "hi-IN",
        words: [
          { text: "Photosynthesis", start: 0.08, end: 0.9614 },
          { text: "मतलब", start: 1.0, end: 1.32 },
          { text: "खाना", start: 1.32, end: 1.6 },
          { text: "बनाना।", start: 1.6, end: 2.0049 },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const result = await createSarvamSpeechToText(NO_DEADLINE).transcribe(webmAudio, {
      languageHints: ["hi"],
      keyTerms: ["photosynthesis", "chlorophyll"],
    });

    expect(result).toEqual({
      ok: true,
      value: {
        text: "Photosynthesis मतलब खाना बनाना।",
        words: [
          { text: "Photosynthesis", startMs: 80, endMs: 961 },
          { text: "मतलब", startMs: 1000, endMs: 1320 },
          { text: "खाना", startMs: 1320, endMs: 1600 },
          { text: "बनाना।", startMs: 1600, endMs: 2005 },
        ],
      },
    });
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    expect(init?.headers).toEqual({
      "api-subscription-key": "sarvam-test-key",
    });
    const form = init?.body as FormData;
    expect(Object.fromEntries([...form.entries()].filter(([name]) => name !== "file"))).toEqual({
      model: "saaras:v4",
      mode: "codemix",
      language_code: "unknown",
      timestamp_granularity: "word",
      keyterms: '["photosynthesis","chlorophyll"]',
    });
    const file = form.get("file") as File;
    expect(file.name).toBe("audio.webm");
    expect(file.type).toBe("audio/webm;codecs=opus");
  });

  it("leaves keyterms out when the class has no glossary yet", async () => {
    vi.stubEnv("SARVAM_API_KEY", "sarvam-test-key");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ transcript: "", words: [] }));
    vi.stubGlobal("fetch", fetchSpy);

    const result = await createSarvamSpeechToText(NO_DEADLINE).transcribe(webmAudio, { keyTerms: [] });

    expect(result).toEqual({ ok: true, value: { text: "", words: [] } });
    expect((fetchSpy.mock.calls[0]![1]?.body as FormData).has("keyterms")).toBe(false);
  });

  it("names the key when Sarvam rejects it", async () => {
    vi.stubEnv("SARVAM_API_KEY", "wrong-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ error: { message: "Invalid" } }, 403)),
    );

    await expect(createSarvamSpeechToText(NO_DEADLINE).transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "Sarvam rejected SARVAM_API_KEY (HTTP 403).",
    });
  });

  it("passes on Sarvam's message, such as audio longer than 30 seconds", async () => {
    vi.stubEnv("SARVAM_API_KEY", "sarvam-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse(
          {
            error: {
              message: "Audio duration exceeds the maximum limit of 30 seconds.",
              code: "invalid_request_error",
              request_id: "20261130_test",
            },
          },
          400,
        ),
      ),
    );

    await expect(createSarvamSpeechToText(NO_DEADLINE).transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "Sarvam HTTP 400: Audio duration exceeds the maximum limit of 30 seconds.",
    });
  });

  it("reports a request that never got an answer", async () => {
    vi.stubEnv("SARVAM_API_KEY", "sarvam-test-key");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")));

    await expect(createSarvamSpeechToText(NO_DEADLINE).transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "Sarvam request failed: fetch failed",
    });
  });
});

describe("timedWords", () => {
  it("gives a word with no time its neighbour's, so every line still has one", () => {
    expect(
      timedWords([
        { text: "Light", start: null, end: 0.4 },
        { text: "splits", start: 0.4, end: null },
        { text: "water.", start: null, end: null },
      ]),
    ).toEqual([
      { text: "Light", startMs: 0, endMs: 400 },
      { text: "splits", startMs: 400, endMs: 400 },
      { text: "water.", startMs: 400, endMs: 400 },
    ]);
  });
});

describe("sarvamKeyTerms", () => {
  it("keeps at most 50 terms of at most 64 characters, in order, without blanks", () => {
    const tooLong = "x".repeat(65);
    const terms = ["  catalyst ", "", tooLong, ...Array.from({ length: 60 }, (_, index) => `term ${index}`)];

    const sent = sarvamKeyTerms(terms);

    expect(sent).toHaveLength(50);
    expect(sent[0]).toBe("catalyst");
    expect(sent).not.toContain(tooLong);
    expect(sent.at(-1)).toBe("term 48");
  });
});
