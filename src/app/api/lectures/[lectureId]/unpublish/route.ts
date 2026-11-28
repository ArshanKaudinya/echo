import { Id } from "@/contracts/common";
import type { LectureResponse } from "@/contracts/lectures";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { unpublishLecture } from "@/server/lectures/unpublish-lecture";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/unpublish">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to stop sharing this lecture.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can stop sharing a lecture.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const outcome = await unpublishLecture(lecture.id);
    if (outcome.ok) return Response.json({ lecture: outcome.lecture } satisfies LectureResponse);
    switch (outcome.reason) {
      case "not_published":
        return apiError(409, "conflict", "This lecture isn't shared.");
      case "not_found":
        return apiError(404, "not_found", LECTURE_NOT_FOUND);
    }
  } catch (error) {
    return failureResponse("lectures", error);
  }
}
