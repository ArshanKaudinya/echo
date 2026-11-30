import type { UpdateClassResponse } from "@/contracts/classes";
import { Id } from "@/contracts/common";
import { getSession } from "@/server/auth/session";
import { rotateClassCode } from "@/server/classes/classes";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const CLASS_NOT_FOUND = "That class doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/classes/[classId]/code">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to change the class code.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only the class's teacher can change its code.");

  const { classId } = await params;
  if (!Id.safeParse(classId).success) return apiError(404, "not_found", CLASS_NOT_FOUND);

  try {
    const rotated = await rotateClassCode(user, classId);
    if (!rotated) return apiError(404, "not_found", CLASS_NOT_FOUND);
    return Response.json({ class: rotated } satisfies UpdateClassResponse);
  } catch (error) {
    return failureResponse("classes", error);
  }
}
