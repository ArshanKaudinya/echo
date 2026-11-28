import { UpdateClassRequest, type UpdateClassResponse } from "@/contracts/classes";
import { Id } from "@/contracts/common";
import { getSession } from "@/server/auth/session";
import { updateClass } from "@/server/classes/classes";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const CLASS_NOT_FOUND = "That class doesn't exist.";

export async function PATCH(request: Request, { params }: RouteContext<"/api/classes/[classId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to rename this class.");

  const { classId } = await params;
  if (user.role !== "teacher" || !Id.safeParse(classId).success) return apiError(404, "not_found", CLASS_NOT_FOUND);

  const body = UpdateClassRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "invalid_request", "Give the class a name of up to 80 characters and a subject of up to 40.");
  }

  try {
    const updated = await updateClass(user, classId, body.data);
    if (!updated) return apiError(404, "not_found", CLASS_NOT_FOUND);
    return Response.json({ class: updated } satisfies UpdateClassResponse);
  } catch (error) {
    return failureResponse("classes", error);
  }
}
