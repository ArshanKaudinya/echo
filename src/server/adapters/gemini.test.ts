import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import { getEmbeddings, getLanguageModel } from "@/server/adapters";
import { Deadline } from "@/server/deadline";

function hangUntilAborted(): ReturnType<typeof vi.fn<typeof fetch>> {
  return vi.fn<typeof fetch>(
    (input, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
        signal?.addEventListener("abort", () => reject(signal.reason));
      }),
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function requestOf(fetchSpy: ReturnType<typeof vi.fn<typeof fetch>>, call = 0) {
  const [input, init] = fetchSpy.mock.calls[call]!;
  if (input instanceof Request) {
    return {
      url: input.url,
      body: JSON.parse(await input.clone().text()) as Record<string, unknown>,
    };
  }
  return {
    url: String(input),
    body: JSON.parse(String(init?.body)) as Record<string, unknown>,
  };
}

function embeddingResponse(firstValue: number, dimensions = EMBEDDING_DIMENSIONS) {
  return jsonResponse({
    embeddings: [{ values: [firstValue, ...new Array(dimensions - 1).fill(0)] }],
  });
}

describe("Gemini language model", () => {
  it("reports key_not_set without calling the network when GEMINI_API_KEY is empty", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const languageModel = getLanguageModel();

    expect(languageModel.isConfigured()).toBe(false);
    await expect(
      languageModel.complete({
        instructions: "Be brief.",
        messages: [{ role: "user", content: "Hi" }],
        maxOutputTokens: 100,
      }),
    ).resolves.toEqual({
      ok: false,
      reason: "key_not_set",
      missing: ["GEMINI_API_KEY"],
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends a stateless interaction with the conversation, thinking level and JSON schema", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubEnv("GEMINI_CHAT_MODEL", "");
    vi.stubEnv("GEMINI_THINKING_LEVEL", "");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        id: "int_1",
        status: "completed",
        output_text: '{"answer":"Leaves make food."}',
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const answerSchema = {
      type: "object",
      properties: { answer: { type: "string" } },
      required: ["answer"],
    };

    const result = await getLanguageModel().complete({
      instructions: "Answer from the lecture.",
      messages: [
        { role: "user", content: "What is photosynthesis?" },
        { role: "assistant", content: "Plants making food from light." },
        { role: "user", content: "Simpler please." },
      ],
      maxOutputTokens: 400,
      jsonSchema: answerSchema,
    });

    expect(result).toEqual({
      ok: true,
      value: { text: '{"answer":"Leaves make food."}' },
    });
    const { url, body } = await requestOf(fetchSpy);
    expect(url).toContain("/interactions");
    expect(body).toMatchObject({
      model: "gemini-3.5-flash-lite",
      system_instruction: "Answer from the lecture.",
      input: [
        {
          type: "user_input",
          content: [{ type: "text", text: "What is photosynthesis?" }],
        },
        {
          type: "model_output",
          content: [{ type: "text", text: "Plants making food from light." }],
        },
        {
          type: "user_input",
          content: [{ type: "text", text: "Simpler please." }],
        },
      ],
      generation_config: { max_output_tokens: 400, thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: answerSchema,
      },
      store: false,
    });
  });

  it("rejects an unknown GEMINI_THINKING_LEVEL without calling the network", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubEnv("GEMINI_THINKING_LEVEL", "extreme");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getLanguageModel().complete({
      instructions: "Be brief.",
      messages: [{ role: "user", content: "Hi" }],
      maxOutputTokens: 100,
    });

    expect(result).toEqual({
      ok: false,
      reason: "provider_error",
      message: "GEMINI_THINKING_LEVEL must be one of: minimal, low, medium, high, xhigh.",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("reports an interaction that did not complete, with Gemini's error detail", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubEnv("GEMINI_THINKING_LEVEL", "");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({
          id: "int_1",
          status: "incomplete",
          errors: [{ code: "MAX_TOKENS", message: "Output limit reached" }],
        }),
      ),
    );

    const result = await getLanguageModel().complete({
      instructions: "Be brief.",
      messages: [{ role: "user", content: "Hi" }],
      maxOutputTokens: 100,
    });

    expect(result).toEqual({
      ok: false,
      reason: "provider_error",
      message: "Gemini interaction incomplete: Output limit reached",
    });
  });

  it("does not echo the key when Gemini rejects it", async () => {
    vi.stubEnv("GEMINI_API_KEY", "AIza-secret-key-value");
    vi.stubEnv("GEMINI_THINKING_LEVEL", "");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: 400,
              message: "API key not valid. Please pass a valid API key.",
              status: "INVALID_ARGUMENT",
            },
          },
          400,
        ),
      ),
    );

    const result = await getLanguageModel().complete({
      instructions: "Be brief.",
      messages: [{ role: "user", content: "Hi" }],
      maxOutputTokens: 100,
    });

    expect(result).toEqual({
      ok: false,
      reason: "provider_error",
      message: "Gemini rejected GEMINI_API_KEY (HTTP 400).",
    });
  });

  it("gives up when the deadline passes before Gemini answers", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubEnv("GEMINI_THINKING_LEVEL", "");
    vi.stubGlobal("fetch", hangUntilAborted());
    const startedAt = Date.now();

    const result = await getLanguageModel(Deadline.after(100)).complete({
      instructions: "Be brief.",
      messages: [{ role: "user", content: "Hi" }],
      maxOutputTokens: 100,
    });

    expect(result).toMatchObject({ ok: false, reason: "provider_error" });
    expect(Date.now() - startedAt).toBeLessThan(1_000);
  });

  it("skips a retry the deadline leaves no room for", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubEnv("GEMINI_THINKING_LEVEL", "");
    const fetchSpy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: { code: 503, message: "High demand", status: "UNAVAILABLE" },
          },
          503,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          id: "int_1",
          status: "completed",
          output_text: "Hello.",
        }),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getLanguageModel(Deadline.after(3_000)).complete({
      instructions: "Be brief.",
      messages: [{ role: "user", content: "Hi" }],
      maxOutputTokens: 100,
    });

    expect(result.ok).toBe(false);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });
});

describe("Gemini embeddings", () => {
  it("reports key_not_set without calling the network when GEMINI_API_KEY is empty", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const embeddings = getEmbeddings();

    expect(embeddings.isConfigured()).toBe(false);
    await expect(embeddings.embed(["photosynthesis"], "query")).resolves.toEqual({
      ok: false,
      reason: "key_not_set",
      missing: ["GEMINI_API_KEY"],
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns an empty list for no texts without calling the network", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(getEmbeddings().embed([], "document")).resolves.toEqual({
      ok: true,
      value: [],
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("embeds each document separately in the document format, keeping input order", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubEnv("GEMINI_EMBEDDINGS_MODEL", "");
    const fetchSpy = vi.fn<typeof fetch>(async (_input, init) => {
      const text = JSON.stringify(JSON.parse(String(init?.body)));
      return embeddingResponse(text.includes("chlorophyll") ? 2 : 1);
    });
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getEmbeddings().embed(["Plants need light.", "Leaves hold chlorophyll."], "document");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.map((vector) => vector[0])).toEqual([1, 2]);
    expect(result.value.every((vector) => vector.length === EMBEDDING_DIMENSIONS)).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const bodies = await Promise.all(
      [0, 1].map(async (call) => JSON.stringify((await requestOf(fetchSpy, call)).body)),
    );
    expect(bodies.some((body) => body.includes("title: none | text: Plants need light."))).toBe(true);
    expect(bodies.every((body) => body.includes("gemini-embedding-2"))).toBe(true);
    expect(bodies.every((body) => body.includes(String(EMBEDDING_DIMENSIONS)))).toBe(true);
  });

  it("formats a question as a question-answering query", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    const fetchSpy = vi.fn<typeof fetch>(async () => embeddingResponse(1));
    vi.stubGlobal("fetch", fetchSpy);

    await getEmbeddings().embed(["Why are leaves green?"], "query");

    expect(JSON.stringify((await requestOf(fetchSpy)).body)).toContain(
      "task: question answering | query: Why are leaves green?",
    );
  });

  it("reports a vector of the wrong size instead of returning it", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => embeddingResponse(1, 3072)),
    );

    const result = await getEmbeddings().embed(["Plants need light."], "document");

    expect(result).toEqual({
      ok: false,
      reason: "provider_error",
      message: `Gemini returned a 3072-dimension embedding; expected ${EMBEDDING_DIMENSIONS}.`,
    });
  });

  it("retries a request Gemini rejects as overloaded", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    const fetchSpy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: { code: 503, message: "High demand", status: "UNAVAILABLE" },
          },
          503,
        ),
      )
      .mockResolvedValueOnce(embeddingResponse(1));
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getEmbeddings().embed(["Plants need light."], "document");

    expect(result.ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("does not retry a request Gemini rejects as invalid", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: 400,
            message: "Bad input",
            status: "INVALID_ARGUMENT",
          },
        },
        400,
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getEmbeddings().embed(["Plants need light."], "document");

    expect(result.ok).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("stops starting new requests after one fails", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    const fetchSpy = vi.fn<typeof fetch>(async () =>
      jsonResponse(
        {
          error: {
            code: 429,
            message: "Quota exceeded",
            status: "RESOURCE_EXHAUSTED",
          },
        },
        429,
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const texts = Array.from({ length: 20 }, (_, index) => `Segment ${index}`);

    const result = await getEmbeddings().embed(texts, "document");

    expect(result.ok).toBe(false);
    if (result.ok || result.reason !== "provider_error") return;
    expect(result.message).toContain("HTTP 429");
    expect(fetchSpy.mock.calls.length).toBeLessThan(texts.length);
  });

  it("gives up when the deadline passes before Gemini answers", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    vi.stubGlobal("fetch", hangUntilAborted());
    const startedAt = Date.now();

    const result = await getEmbeddings(Deadline.after(100)).embed(["Plants need light."], "document");

    expect(result).toMatchObject({ ok: false, reason: "provider_error" });
    expect(Date.now() - startedAt).toBeLessThan(1_000);
  });

  it("skips a retry the deadline leaves no room for", async () => {
    vi.stubEnv("GEMINI_API_KEY", "gemini-test-key");
    const fetchSpy = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: { code: 503, message: "High demand", status: "UNAVAILABLE" },
          },
          503,
        ),
      )
      .mockResolvedValueOnce(embeddingResponse(1));
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getEmbeddings(Deadline.after(3_000)).embed(["Plants need light."], "document");

    expect(result.ok).toBe(false);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });
});
