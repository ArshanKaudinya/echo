import { Id } from "@/contracts/common";
import { ShareQuestionRequest, type MyQuestionResponse } from "@/contracts/student";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { shareQuestion } from "@/server/questions/share-question";

const QUESTION_NOT_FOUND = "That question doesn't exist.";

export async function POST(request: Request, { params }: RouteContext<"/api/questions/[questionId]/share">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to ask your class.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can ask their class.");

  const { questionId } = await params;
  if (!Id.safeParse(questionId).success) return apiError(404, "not_found", QUESTION_NOT_FOUND);

  const body = ShareQuestionRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Write the doubt you want to ask your class.");

  try {
    const result = await shareQuestion(questionId, user.userId, body.data.text);
    switch (result.kind) {
      case "not_found":
        return apiError(404, "not_found", QUESTION_NOT_FOUND);
      case "already_shared":
        return apiError(409, "conflict", "You already asked your class about this.");
      case "already_understood":
        return apiError(409, "conflict", "You marked this answer as understood.");
      case "shared":
        return Response.json({ question: result.question } satisfies MyQuestionResponse);
    }
  } catch (error) {
    return failureResponse("questions", error);
  }
}
