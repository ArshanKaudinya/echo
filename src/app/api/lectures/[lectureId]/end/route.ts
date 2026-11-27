import { Id } from "@/contracts/common";
import type { LectureResponse } from "@/contracts/lectures";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";
import { endLecture, findLecture } from "@/server/lectures/lectures";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/end">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to end this class.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can end a class.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    return Response.json({ lecture: await endLecture(lecture) } satisfies LectureResponse);
  } catch (error) {
    return databaseUnavailable("lectures", error);
  }
}
