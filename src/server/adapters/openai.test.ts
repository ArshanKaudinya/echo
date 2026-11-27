import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import { getEmbeddings, getLanguageModel } from "@/server/adapters";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function requestBodyOf(fetchSpy: ReturnType<typeof vi.fn<typeof fetch>>): Record<string, unknown> {
  const init = fetchSpy.mock.calls[0]![1];
  return JSON.parse(String(init?.body));
}

const completedResponse = {
  id: "resp_1",
  object: "response",
  created_at: 0,
  status: "completed",
  model: "gpt-6-luna",
  output: [
    {
      type: "message",
      id: "msg_1",
      role: "assistant",
      status: "completed",
      content: [{ type: "output_text", text: '{"answer":"Leaves make food."}', annotations: [] }],
    },
  ],
};

describe("OpenAI language model", () => {
  it("reports key_not_set without calling the network when OPENAI_API_KEY is empty", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const languageModel = getLanguageModel();

    expect(languageModel.isConfigured()).toBe(false);
    await expect(
      languageModel.complete({ instructions: "Be brief.", messages: [{ role: "user", content: "Hi" }] }),
    ).resolves.toEqual({ ok: false, reason: "key_not_set", missing: ["OPENAI_API_KEY"] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends a Responses API request with strict structured output", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubEnv("OPENAI_CHAT_MODEL", "");
    vi.stubEnv("OPENAI_REASONING_EFFORT", "");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(completedResponse));
    vi.stubGlobal("fetch", fetchSpy);
    const answerSchema = {
      type: "object",
      properties: { answer: { type: "string" } },
      required: ["answer"],
      additionalProperties: false,
    };

    const result = await getLanguageModel().complete({
      instructions: "Answer from the lecture.",
      messages: [
        { role: "user", content: "What is photosynthesis?" },
        { role: "assistant", content: "It is how plants make food." },
        { role: "user", content: "Simpler please." },
      ],
      maxOutputTokens: 400,
      jsonSchema: { name: "doubt_answer", schema: answerSchema },
    });

    expect(String(fetchSpy.mock.calls[0]![0])).toBe("https://api.openai.com/v1/responses");
    expect(requestBodyOf(fetchSpy)).toEqual({
      model: "gpt-6-luna",
      instructions: "Answer from the lecture.",
      input: [
        { role: "user", content: "What is photosynthesis?" },
        { role: "assistant", content: "It is how plants make food." },
        { role: "user", content: "Simpler please." },
      ],
      max_output_tokens: 400,
      reasoning: { effort: "none" },
      store: false,
      text: { format: { type: "json_schema", name: "doubt_answer", schema: answerSchema, strict: true } },
    });
    expect(result).toEqual({ ok: true, value: { text: '{"answer":"Leaves make food."}' } });
  });

  it("omits the text format when no JSON schema is requested", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubEnv("OPENAI_REASONING_EFFORT", "low");
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(completedResponse));
    vi.stubGlobal("fetch", fetchSpy);

    await getLanguageModel().complete({ instructions: "Be brief.", messages: [{ role: "user", content: "Hi" }] });

    const body = requestBodyOf(fetchSpy);
    expect(body).not.toHaveProperty("text");
    expect(body).not.toHaveProperty("max_output_tokens");
    expect(body.reasoning).toEqual({ effort: "low" });
  });

  it("returns provider_error when the response was cut off by max_output_tokens", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({ ...completedResponse, status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }),
      ),
    );

    await expect(
      getLanguageModel().complete({ instructions: "Be brief.", messages: [{ role: "user", content: "Hi" }] }),
    ).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "OpenAI response incomplete: max_output_tokens",
    });
  });

  it("returns provider_error when the model refuses", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({
          ...completedResponse,
          output: [
            {
              type: "message",
              id: "msg_1",
              role: "assistant",
              status: "completed",
              content: [{ type: "refusal", refusal: "I can't help with that." }],
            },
          ],
        }),
      ),
    );

    await expect(
      getLanguageModel().complete({ instructions: "Be brief.", messages: [{ role: "user", content: "Hi" }] }),
    ).resolves.toEqual({ ok: false, reason: "provider_error", message: "OpenAI refused: I can't help with that." });
  });

  it("rejects an unknown OPENAI_REASONING_EFFORT without calling the network", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubEnv("OPENAI_REASONING_EFFORT", "extreme");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getLanguageModel().complete({
      instructions: "Be brief.",
      messages: [{ role: "user", content: "Hi" }],
    });

    expect(result).toEqual({
      ok: false,
      reason: "provider_error",
      message: "OPENAI_REASONING_EFFORT must be one of: none, minimal, low, medium, high, xhigh, max.",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not echo the key fragment OpenAI includes in a 401 message", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse(
          { error: { message: "Incorrect API key provided: sk-test-***key.", type: "invalid_request_error", code: "invalid_api_key" } },
          401,
        ),
      ),
    );

    await expect(
      getLanguageModel().complete({ instructions: "Be brief.", messages: [{ role: "user", content: "Hi" }] }),
    ).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: "OpenAI rejected OPENAI_API_KEY (HTTP 401).",
    });
  });
});

describe("OpenAI embeddings", () => {
  it("reports key_not_set without calling the network when OPENAI_API_KEY is empty", async () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const embeddings = getEmbeddings();

    expect(embeddings.isConfigured()).toBe(false);
    await expect(embeddings.embed(["chlorophyll"])).resolves.toEqual({
      ok: false,
      reason: "key_not_set",
      missing: ["OPENAI_API_KEY"],
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns an empty list for empty input without calling the network", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(getEmbeddings().embed([])).resolves.toEqual({ ok: true, value: [] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("requests EMBEDDING_DIMENSIONS and returns vectors in input order", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubEnv("OPENAI_EMBEDDINGS_MODEL", "");
    const firstVector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.1);
    const secondVector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.2);
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({
        object: "list",
        model: "text-embedding-3-small",
        data: [
          { object: "embedding", index: 1, embedding: secondVector },
          { object: "embedding", index: 0, embedding: firstVector },
        ],
        usage: { prompt_tokens: 4, total_tokens: 4 },
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const result = await getEmbeddings().embed(["chlorophyll", "stomata"]);

    expect(requestBodyOf(fetchSpy)).toMatchObject({
      model: "text-embedding-3-small",
      input: ["chlorophyll", "stomata"],
      dimensions: EMBEDDING_DIMENSIONS,
    });
    expect(result).toEqual({ ok: true, value: [firstVector, secondVector] });
  });

  it("returns provider_error when a vector has the wrong length", async () => {
    vi.stubEnv("OPENAI_API_KEY", "sk-test-key");
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        jsonResponse({
          object: "list",
          model: "text-embedding-3-small",
          data: [{ object: "embedding", index: 0, embedding: [0.1, 0.2, 0.3] }],
          usage: { prompt_tokens: 2, total_tokens: 2 },
        }),
      ),
    );

    await expect(getEmbeddings().embed(["chlorophyll"])).resolves.toEqual({
      ok: false,
      reason: "provider_error",
      message: `OpenAI returned a 3-dimension embedding; expected ${EMBEDDING_DIMENSIONS}.`,
    });
  });
});
