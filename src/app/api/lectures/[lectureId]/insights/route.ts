import { Id } from "@/contracts/common";
import type { LectureInsightsResponse } from "@/contracts/insights";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { findLectureInsights } from "@/server/insights/lecture-insights";
import { findLecture } from "@/server/lectures/lectures";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function GET(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/insights">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see this lecture's insights.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can see insights.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    return Response.json((await findLectureInsights(lecture.id)) satisfies LectureInsightsResponse);
  } catch (error) {
    return failureResponse("insights", error);
  }
}
