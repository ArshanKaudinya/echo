import { Id } from "@/contracts/common";
import { QuestionOutcomeRequest, type MyQuestionResponse } from "@/contracts/student";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { recordQuestionOutcome } from "@/server/questions/question-outcome";

const QUESTION_NOT_FOUND = "That question doesn't exist.";

export async function PATCH(request: Request, { params }: RouteContext<"/api/questions/[questionId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to rate an answer.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can rate Echo's answers.");

  const { questionId } = await params;
  if (!Id.safeParse(questionId).success) return apiError(404, "not_found", QUESTION_NOT_FOUND);

  const body = QuestionOutcomeRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Say whether you understood the answer.");

  try {
    const result = await recordQuestionOutcome(questionId, user.userId, body.data.outcome);
    switch (result.kind) {
      case "not_found":
        return apiError(404, "not_found", QUESTION_NOT_FOUND);
      case "already_rated":
        return apiError(409, "conflict", "You already rated this answer.");
      case "recorded":
        return Response.json({ question: result.question } satisfies MyQuestionResponse);
    }
  } catch (error) {
    return failureResponse("questions", error);
  }
}
