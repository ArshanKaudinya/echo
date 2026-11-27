import { Id } from "@/contracts/common";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";
import { askDependencies } from "@/server/questions/ask-dependencies";
import { askFailureResponse } from "@/server/questions/ask-failure-response";
import { answerFromTextbook, type AskOutcome } from "@/server/questions/ask-service";
import { authorizeStudent } from "@/server/questions/student-access";

export async function POST(_request: Request, { params }: RouteContext<"/api/questions/[questionId]/textbook">) {
  const { questionId } = await params;
  const access = await authorizeStudent();
  if (!access.ok) return access.response;
  if (!Id.safeParse(questionId).success) return apiError(404, "not_found", "That question doesn't exist.");

  let outcome: AskOutcome;
  try {
    outcome = await answerFromTextbook(askDependencies(), { questionId, studentId: access.student.userId });
  } catch (error) {
    return databaseUnavailable("questions", error);
  }
  return outcome.ok ? Response.json(outcome.response) : askFailureResponse(outcome.failure);
}
