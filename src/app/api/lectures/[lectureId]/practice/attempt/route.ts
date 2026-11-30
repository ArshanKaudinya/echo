import { Id } from "@/contracts/common";
import { PracticeAttemptRequest, type PracticeAttemptResponse } from "@/contracts/student";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { ratePracticeAttempt, recordPracticeAttempt } from "@/server/practice/practice-attempts";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/practice/attempt">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to try the practice question.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can try the practice question.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const body = PracticeAttemptRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "invalid_request", "Write an answer of up to 2,000 characters, or say how yours compared.");
  }

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const outcome =
      "response" in body.data
        ? await recordPracticeAttempt(lecture.id, user.userId, body.data.revision, body.data.response)
        : await ratePracticeAttempt(lecture.id, user.userId, body.data.revision, body.data.selfAssessment);
    switch (outcome.kind) {
      case "saved":
        return Response.json({ practice: outcome.practice } satisfies PracticeAttemptResponse);
      case "no_practice":
        return apiError(404, "not_found", "This lecture has no practice question.");
      case "stale_revision":
        return apiError(409, "conflict", "The teacher has changed this practice question. Reload to see the new one.");
      case "no_attempt":
        return apiError(409, "conflict", "Try the question before comparing your answer.");
    }
  } catch (error) {
    return failureResponse("practice", error);
  }
}
