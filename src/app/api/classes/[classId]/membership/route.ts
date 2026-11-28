import { Id } from "@/contracts/common";
import { getSession } from "@/server/auth/session";
import { leaveClass } from "@/server/classes/classes";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const NOT_A_MEMBER = "You aren't in that class.";

export async function DELETE(_request: Request, { params }: RouteContext<"/api/classes/[classId]/membership">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to leave a class.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can leave classes.");

  const { classId } = await params;
  if (!Id.safeParse(classId).success) return apiError(404, "not_found", NOT_A_MEMBER);

  try {
    if (!(await leaveClass(user, classId))) return apiError(404, "not_found", NOT_A_MEMBER);
    return new Response(null, { status: 204 });
  } catch (error) {
    return failureResponse("classes", error);
  }
}
