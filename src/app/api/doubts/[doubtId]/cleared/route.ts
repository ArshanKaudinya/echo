import { Id } from "@/contracts/common";
import type { TeacherClassDoubtResponse } from "@/contracts/teacher";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { setCleared } from "@/server/teacher/teacher-class-doubts";

const DOUBT_NOT_FOUND = "That doubt doesn't exist.";

type ClearedContext = RouteContext<"/api/doubts/[doubtId]/cleared">;

export async function PUT(_request: Request, context: ClearedContext) {
  return respond(context, true);
}

export async function DELETE(_request: Request, context: ClearedContext) {
  return respond(context, false);
}

async function respond({ params }: ClearedContext, cleared: boolean): Promise<Response> {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to mark a doubt as taken up in class.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can mark doubts as taken up in class.");

  const { doubtId } = await params;
  if (!Id.safeParse(doubtId).success) return apiError(404, "not_found", DOUBT_NOT_FOUND);

  try {
    const doubt = await setCleared(doubtId, user.userId, cleared);
    if (!doubt) return apiError(404, "not_found", DOUBT_NOT_FOUND);
    return Response.json({ doubt } satisfies TeacherClassDoubtResponse);
  } catch (error) {
    return failureResponse("doubts", error);
  }
}
