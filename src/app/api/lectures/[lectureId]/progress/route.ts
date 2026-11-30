import { Id } from "@/contracts/common";
import { SaveProgressRequest } from "@/contracts/student";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { saveProgress } from "@/server/student/progress";
import { findStudentLecture } from "@/server/student/student-lectures";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

/** `request.json()` parses the body text whatever its content type, so `navigator.sendBeacon`'s text/plain body works. */
export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/progress">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to save your place in this lecture.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students save their place in a lecture.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const body = SaveProgressRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Send the playback position in whole milliseconds.");

  try {
    const lecture = await findStudentLecture(lectureId, user.userId);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    await saveProgress(user.userId, lecture.id, body.data, lecture.durationMs);
    return new Response(null, { status: 204 });
  } catch (error) {
    return failureResponse("progress", error);
  }
}
