import { describe, expect, it, vi } from "vitest";
import { askFailureResponse } from "./ask-failure-response";

describe("askFailureResponse", () => {
  it("answers 503 key_not_set naming the service and the missing key", async () => {
    const response = askFailureResponse({ reason: "key_not_set", service: "embeddings", missing: ["GEMINI_API_KEY"] });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: {
        code: "key_not_set",
        message: "Embeddings key not set (GEMINI_API_KEY). Echo can't answer until it is added.",
      },
    });
  });

  it("answers 502 provider_error without exposing the provider's message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = askFailureResponse({
      reason: "provider_error",
      service: "language_model",
      message: "Gemini request failed (HTTP 500): internal",
    });

    expect(response.status).toBe(502);
    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe("provider_error");
    expect(body.error.message).not.toContain("Gemini");
  });

  it("answers 404 for a question the student cannot see", () => {
    expect(askFailureResponse({ reason: "question_not_found" }).status).toBe(404);
  });

  it("answers 409 for a question that cannot be followed up or answered from the textbook", () => {
    expect(askFailureResponse({ reason: "nothing_to_follow_up" }).status).toBe(409);
    expect(askFailureResponse({ reason: "answered_from_class" }).status).toBe(409);
  });
});
