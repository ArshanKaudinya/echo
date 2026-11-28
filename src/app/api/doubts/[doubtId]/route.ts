import { Id } from "@/contracts/common";
import { getSession } from "@/server/auth/session";
import { removeDoubt } from "@/server/doubts/doubt-wall";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const DOUBT_NOT_FOUND = "That doubt doesn't exist.";

export async function DELETE(_request: Request, { params }: RouteContext<"/api/doubts/[doubtId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to remove a doubt.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can remove doubts.");

  const { doubtId } = await params;
  if (!Id.safeParse(doubtId).success) return apiError(404, "not_found", DOUBT_NOT_FOUND);

  try {
    if (!(await removeDoubt(doubtId, user.userId))) return apiError(404, "not_found", DOUBT_NOT_FOUND);
    return new Response(null, { status: 204 });
  } catch (error) {
    return failureResponse("doubts", error);
  }
}
