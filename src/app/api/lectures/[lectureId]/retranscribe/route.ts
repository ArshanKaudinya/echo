import { Id } from "@/contracts/common";
import type { RetranscribeResponse } from "@/contracts/teacher";
import { getSession } from "@/server/auth/session";
import { routeDeadline } from "@/server/deadline";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { retranscribeLecture } from "@/server/lectures/retranscribe-lecture";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/retranscribe">) {
  const deadline = routeDeadline();
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to caption this lecture.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can caption a lecture.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const limited = await enforceRateLimit("segmentUpload", `${user.userId}:${lectureId}`);
    if (limited) return limited;

    const outcome = await retranscribeLecture(lecture, deadline);
    if (outcome.ok) return Response.json({ coverage: outcome.coverage } satisfies RetranscribeResponse);
    switch (outcome.reason) {
      case "lecture_published":
        return apiError(409, "conflict", "This lecture is already published.");
      case "key_not_set":
        return apiError(503, "key_not_set", "Speech-to-text key not set, so Echo can't caption these parts yet.");
    }
  } catch (error) {
    return failureResponse("segments", error);
  }
}
