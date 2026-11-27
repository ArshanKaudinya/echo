import "server-only";
import { apiError } from "@/server/http/api-error";
import type { AiService, AskFailure } from "./ask-service";

const SERVICE_NAMES: Record<AiService, string> = {
  embeddings: "Embeddings",
  language_model: "Language-model",
};

export function askFailureResponse(failure: AskFailure): Response {
  switch (failure.reason) {
    case "key_not_set":
      return apiError(
        503,
        "key_not_set",
        `${SERVICE_NAMES[failure.service]} key not set (${failure.missing.join(", ")}). Echo can't answer until it is added.`,
      );
    case "provider_error":
      console.error(`[questions] ${failure.service} failed: ${failure.message}`);
      return apiError(502, "provider_error", "Echo couldn't get an answer right now. Please try again.");
    case "question_not_found":
      return apiError(404, "not_found", "That question doesn't exist.");
    case "nothing_to_follow_up":
      return apiError(409, "conflict", "That question has no answer to follow up on.");
    case "answered_from_class":
      return apiError(409, "conflict", "That question was already answered from class.");
  }
}
