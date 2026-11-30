import { Id } from "@/contracts/common";
import { TeacherReplyRequest } from "@/contracts/doubts";
import type { TeacherClassDoubtResponse } from "@/contracts/teacher";
import { getSession } from "@/server/auth/session";
import { setTeacherReply } from "@/server/doubts/teacher-reply";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const DOUBT_NOT_FOUND = "That doubt doesn't exist.";

type ReplyContext = RouteContext<"/api/doubts/[doubtId]/reply">;

export async function PUT(request: Request, { params }: ReplyContext) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to reply to a doubt.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can reply to doubts.");

  const { doubtId } = await params;
  if (!Id.safeParse(doubtId).success) return apiError(404, "not_found", DOUBT_NOT_FOUND);

  const body = TeacherReplyRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Write a reply of up to 600 characters.");

  try {
    const doubt = await setTeacherReply(doubtId, user.userId, body.data.text);
    if (!doubt) return apiError(404, "not_found", DOUBT_NOT_FOUND);
    return Response.json({ doubt } satisfies TeacherClassDoubtResponse);
  } catch (error) {
    return failureResponse("doubts", error);
  }
}

export async function DELETE(_request: Request, { params }: ReplyContext) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to remove a reply.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can remove a reply.");

  const { doubtId } = await params;
  if (!Id.safeParse(doubtId).success) return apiError(404, "not_found", DOUBT_NOT_FOUND);

  try {
    const doubt = await setTeacherReply(doubtId, user.userId, null);
    if (!doubt) return apiError(404, "not_found", DOUBT_NOT_FOUND);
    return Response.json({ doubt } satisfies TeacherClassDoubtResponse);
  } catch (error) {
    return failureResponse("doubts", error);
  }
}
