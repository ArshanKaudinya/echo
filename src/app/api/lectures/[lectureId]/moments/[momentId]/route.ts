import { Id } from "@/contracts/common";
import { UpdateKeyMomentRequest, type KeyMomentResponse } from "@/contracts/moments";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { deleteKeyMoment, titleKeyMoment } from "@/server/moments/key-moments";
import { TOO_MANY_TITLED_MOMENTS } from "../too-many-titled";

const MOMENT_NOT_FOUND = "That key moment doesn't exist.";

type MomentContext = RouteContext<"/api/lectures/[lectureId]/moments/[momentId]">;

export async function PATCH(request: Request, { params }: MomentContext) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to title a key moment.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can title key moments.");

  const { lectureId, momentId } = await params;
  if (!Id.safeParse(lectureId).success || !Id.safeParse(momentId).success) {
    return apiError(404, "not_found", MOMENT_NOT_FOUND);
  }

  const body = UpdateKeyMomentRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Give the key moment a title of up to 80 characters.");

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", MOMENT_NOT_FOUND);
    const result = await titleKeyMoment(lecture.id, momentId, body.data.title);
    switch (result.kind) {
      case "not_found":
        return apiError(404, "not_found", MOMENT_NOT_FOUND);
      case "too_many_titled":
        return apiError(409, "conflict", TOO_MANY_TITLED_MOMENTS);
      case "saved":
        return Response.json({ moment: result.moment } satisfies KeyMomentResponse);
    }
  } catch (error) {
    return failureResponse("moments", error);
  }
}

export async function DELETE(_request: Request, { params }: MomentContext) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to delete a key moment.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can delete key moments.");

  const { lectureId, momentId } = await params;
  if (!Id.safeParse(lectureId).success || !Id.safeParse(momentId).success) {
    return apiError(404, "not_found", MOMENT_NOT_FOUND);
  }

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture || !(await deleteKeyMoment(lecture.id, momentId))) return apiError(404, "not_found", MOMENT_NOT_FOUND);
    return new Response(null, { status: 204 });
  } catch (error) {
    return failureResponse("moments", error);
  }
}
