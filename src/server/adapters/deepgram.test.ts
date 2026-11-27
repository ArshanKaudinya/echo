import { describe, expect, it, vi } from "vitest";
import { getSpeechToText } from "@/server/adapters";

const webmAudio = { bytes: new Uint8Array([1, 2, 3]), contentType: "audio/webm" };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Deepgram speech-to-text", () => {
  it("reports key_not_set without calling the network when DEEPGRAM_API_KEY is empty", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const speechToText = getSpeechToText();

    expect(speechToText.isConfigured()).toBe(false);
    await expect(speechToText.transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "key_not_set",
      missing: ["DEEPGRAM_API_KEY"],
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends raw audio with multilingual parameters and maps words to milliseconds", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-test-key");
    vi.stubEnv("DEEPGRAM_MODEL", "");
    vi.stubEnv("DEEPGRAM_LANGUAGE", "");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        metadata: { request_id: "req-1" },
        results: {
          channels: [
            {
              alternatives: [
                {
                  transcript: "Photosynthesis matlab khana banana.",
                  confidence: 0.93,
                  languages: ["hi", "en"],
                  words: [
                    { word: "photosynthesis", punctuated_word: "Photosynthesis", start: 0.08, end: 0.9614, confidence: 0.98, language: "en" },
                    { word: "matlab", punctuated_word: "matlab", start: 1.0, end: 1.32, confidence: 0.91, language: "hi" },
                    { word: "khana", punctuated_word: "khana", start: 1.32, end: 1.6, confidence: 0.9, language: "hi" },
                    { word: "banana", punctuated_word: "banana.", start: 1.6, end: 2.0049, confidence: 0.88, language: "hi" },
                  ],
                },
              ],
            },
          ],
        },
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getSpeechToText().transcribe(webmAudio, {
      languageHints: ["hi"],
      keyTerms: ["chlorophyll", "stomata"],
    });

    expect(fetchSpy).toHaveBeenCalledOnce();
    const [url, init] = fetchSpy.mock.calls[0]!;
    const params = new URL(String(url)).searchParams;
    expect(String(url)).toMatch(/^https:\/\/api\.deepgram\.com\/v1\/listen\?/);
    expect(params.get("model")).toBe("nova-3");
    expect(params.get("language")).toBe("multi");
    expect(params.get("smart_format")).toBe("true");
    expect(params.getAll("language_hint")).toEqual(["en", "hi"]);
    expect(params.getAll("keyterm")).toEqual(["chlorophyll", "stomata"]);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Token dg-test-key");
    expect(new Headers(init?.headers).get("Content-Type")).toBe("audio/webm");
    expect(init?.body).toEqual(new Uint8Array([1, 2, 3]));

    expect(result).toEqual({
      ok: true,
      value: {
        text: "Photosynthesis matlab khana banana.",
        words: [
          { text: "Photosynthesis", startMs: 80, endMs: 961, confidence: 0.98, language: "en" },
          { text: "matlab", startMs: 1000, endMs: 1320, confidence: 0.91, language: "hi" },
          { text: "khana", startMs: 1320, endMs: 1600, confidence: 0.9, language: "hi" },
          { text: "banana.", startMs: 1600, endMs: 2005, confidence: 0.88, language: "hi" },
        ],
        detectedLanguages: ["hi", "en"],
      },
    });
  });

  it("sends no language_hint or keyterm when none are given", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-test-key");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ results: { channels: [{ alternatives: [{ transcript: "", words: [] }] }] } }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getSpeechToText().transcribe(webmAudio);

    const params = new URL(String(fetchSpy.mock.calls[0]![0])).searchParams;
    expect(params.has("language_hint")).toBe(false);
    expect(params.has("keyterm")).toBe(false);
    expect(result).toEqual({ ok: true, value: { text: "", words: [], detectedLanguages: [] } });
  });

  it("derives detected languages from words when Deepgram omits them", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({
          results: {
            channels: [
              {
                alternatives: [
                  {
                    transcript: "ok theek hai",
                    words: [
                      { word: "ok", start: 0, end: 0.2, confidence: 0.9, language: "en" },
                      { word: "theek", start: 0.2, end: 0.5, confidence: 0.9, language: "hi" },
                      { word: "hai", start: 0.5, end: 0.7, confidence: 0.9, language: "hi" },
                    ],
                  },
                ],
              },
            ],
          },
        }),
      ),
    );

    const result = await getSpeechToText().transcribe(webmAudio);

    expect(result.ok && result.value.detectedLanguages).toEqual(["hi", "en"]);
    expect(result.ok && result.value.words.map((word) => word.text)).toEqual(["ok", "theek", "hai"]);
  });

  it("returns Deepgram's error message on an HTTP failure", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({ err_code: "INVALID_QUERY_PARAMETER", err_msg: "Unsupported language_hint.", request_id: "r" }, 400),
      ),
    );

    await expect(getSpeechToText().transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "Deepgram HTTP 400: Unsupported language_hint.",
    });
  });

  it("does not echo the key when Deepgram rejects it", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ err_msg: "Invalid credentials: dg-test-key" }, 401)),
    );

    const result = await getSpeechToText().transcribe(webmAudio);

    expect(result).toEqual({
      ok: false,
      reason: "provider_error",
      message: "Deepgram rejected DEEPGRAM_API_KEY (HTTP 401).",
    });
  });

  it("returns provider_error instead of throwing when the network fails", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-test-key");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")));

    await expect(getSpeechToText().transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "Deepgram request failed: fetch failed",
    });
  });

  it("returns provider_error when the response shape is unexpected", async () => {
    vi.stubEnv("DEEPGRAM_API_KEY", "dg-test-key");
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ request_id: "callback-accepted" })));

    await expect(getSpeechToText().transcribe(webmAudio)).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "Deepgram returned an unexpected response shape.",
    });
  });
});
