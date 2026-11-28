import { Id } from "@/contracts/common";
import { CorrectAnswerRequest, type CorrectAnswerResponse } from "@/contracts/questions";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { correctAnswer } from "@/server/questions/correct-answer";

const QUESTION_NOT_FOUND = "That question doesn't exist.";

export async function PUT(request: Request, { params }: RouteContext<"/api/questions/[questionId]/teacher-answer">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to edit an answer.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can edit Echo's answers.");

  const { questionId } = await params;
  if (!Id.safeParse(questionId).success) return apiError(404, "not_found", QUESTION_NOT_FOUND);

  const body = CorrectAnswerRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Write an answer of up to 2000 characters.");

  try {
    const question = await correctAnswer(questionId, user.userId, body.data.teacherAnswer);
    if (!question) return apiError(404, "not_found", QUESTION_NOT_FOUND);
    return Response.json({ question } satisfies CorrectAnswerResponse);
  } catch (error) {
    return failureResponse("questions", error);
  }
}
