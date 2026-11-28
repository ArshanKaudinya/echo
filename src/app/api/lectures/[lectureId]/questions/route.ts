import { Id } from "@/contracts/common";
import type { ListReviewedQuestionsResponse } from "@/contracts/questions";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { listReviewedQuestions } from "@/server/questions/reviewed-questions";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function GET(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/questions">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see Echo's answers.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can review Echo's answers.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    return Response.json({ questions: await listReviewedQuestions(lecture.id) } satisfies ListReviewedQuestionsResponse);
  } catch (error) {
    return failureResponse("questions", error);
  }
}
