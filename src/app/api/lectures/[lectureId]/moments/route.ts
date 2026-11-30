import { Id } from "@/contracts/common";
import { CreateKeyMomentRequest, type KeyMomentResponse } from "@/contracts/moments";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { createKeyMoment } from "@/server/moments/key-moments";
import { TOO_MANY_TITLED_MOMENTS } from "./too-many-titled";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/moments">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to mark a key moment.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can mark key moments.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const body = CreateKeyMomentRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "invalid_request", "Give a time within the lecture and a title of up to 80 characters, or none.");
  }

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const result = await createKeyMoment(lecture.id, body.data);
    if (result.kind === "too_many_titled") return apiError(409, "conflict", TOO_MANY_TITLED_MOMENTS);
    return Response.json({ moment: result.moment } satisfies KeyMomentResponse, { status: 201 });
  } catch (error) {
    return failureResponse("moments", error);
  }
}
