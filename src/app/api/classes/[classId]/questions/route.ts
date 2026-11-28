import { AskQuestionRequest } from "@/contracts/questions";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { askDependencies } from "@/server/questions/ask-dependencies";
import { askFailureResponse } from "@/server/questions/ask-failure-response";
import { askQuestion, type AskOutcome } from "@/server/questions/ask-service";
import { authorizeClassStudent } from "@/server/questions/student-access";

export const maxDuration = 60;

export async function POST(request: Request, { params }: RouteContext<"/api/classes/[classId]/questions">) {
  const { classId } = await params;
  const access = await authorizeClassStudent(classId);
  if (!access.ok) return access.response;
  const limited = await enforceRateLimit("question", access.student.userId);
  if (limited) return limited;

  const body = AskQuestionRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Type or say a question first.");
  const { heardText, finalText, parentQuestionId, followUp } = body.data;
  if ((parentQuestionId === null) !== (followUp === null)) {
    return apiError(400, "invalid_request", "A follow-up needs both the earlier question and the kind of follow-up.");
  }

  let outcome: AskOutcome;
  try {
    outcome = await askQuestion(askDependencies(), {
      classId,
      studentId: access.student.userId,
      heardText,
      finalText,
      followUp: parentQuestionId && followUp ? { parentQuestionId, kind: followUp } : null,
    });
  } catch (error) {
    return failureResponse("questions", error);
  }
  return outcome.ok ? Response.json(outcome.response) : askFailureResponse(outcome.failure);
}
