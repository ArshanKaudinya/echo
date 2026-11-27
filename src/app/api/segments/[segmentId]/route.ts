import { Id } from "@/contracts/common";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";
import { deleteOwnedSegment } from "@/server/lectures/delete-segment";

const SEGMENT_NOT_FOUND = "That recording doesn't exist.";

export async function DELETE(_request: Request, { params }: RouteContext<"/api/segments/[segmentId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to delete a recording.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can delete recordings.");

  const { segmentId } = await params;
  if (!Id.safeParse(segmentId).success) return apiError(404, "not_found", SEGMENT_NOT_FOUND);

  try {
    if (!(await deleteOwnedSegment(segmentId, user))) return apiError(404, "not_found", SEGMENT_NOT_FOUND);
    return new Response(null, { status: 204 });
  } catch (error) {
    return databaseUnavailable("segments", error);
  }
}
