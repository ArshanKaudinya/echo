import { Id } from "@/contracts/common";
import { getSession } from "@/server/auth/session";
import { removeDoubt } from "@/server/doubts/remove-doubt";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const DOUBT_NOT_FOUND = "That doubt doesn't exist.";

export async function DELETE(_request: Request, { params }: RouteContext<"/api/doubts/[doubtId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to remove a doubt.");

  const { doubtId } = await params;
  if (!Id.safeParse(doubtId).success) return apiError(404, "not_found", DOUBT_NOT_FOUND);

  try {
    switch (await removeDoubt(doubtId, user)) {
      case "removed":
        return new Response(null, { status: 204 });
      case "not_found":
        return apiError(404, "not_found", DOUBT_NOT_FOUND);
      case "not_author":
        return apiError(403, "forbidden", "Only the student who asked this doubt can remove it.");
    }
  } catch (error) {
    return failureResponse("doubts", error);
  }
}
