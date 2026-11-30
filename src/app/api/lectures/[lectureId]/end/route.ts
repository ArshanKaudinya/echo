import { Id } from "@/contracts/common";
import { EndLectureRequest, type LectureResponse } from "@/contracts/lectures";
import type { LectureCoverage } from "@/contracts/teacher";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { endLecture, findLecture, readLectureCoverage } from "@/server/lectures/lectures";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

/** Ending is repeatable: each call can only raise the sealed count, and answers with what the server holds. */
export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/end">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to end this class.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can end a class.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const body = EndLectureRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Send how many parts were recorded, as `recordedParts`.");

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const ended = await endLecture(lecture, body.data.recordedParts);
    const coverage = await readLectureCoverage(ended.id);
    return Response.json({ lecture: ended, coverage } satisfies LectureResponse & { coverage: LectureCoverage });
  } catch (error) {
    return failureResponse("lectures", error);
  }
}
