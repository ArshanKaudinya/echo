import { Id } from "@/contracts/common";
import type { GetLectureResponse } from "@/contracts/lectures";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";
import { findLecture, listSegments } from "@/server/lectures/lectures";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function GET(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see this lecture.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    return Response.json({ lecture, segments: await listSegments(lecture.id) } satisfies GetLectureResponse);
  } catch (error) {
    return databaseUnavailable("lectures", error);
  }
}
