import { Id } from "@/contracts/common";
import type { GetClassResponse } from "@/contracts/classes";
import { getSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";

export async function GET(_request: Request, { params }: RouteContext<"/api/classes/[classId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see this class.");

  const { classId } = await params;
  if (!Id.safeParse(classId).success) return apiError(404, "not_found", "That class doesn't exist.");

  try {
    const found = await findAccessibleClass(classId, user);
    if (!found) return apiError(404, "not_found", "That class doesn't exist.");
    return Response.json({ class: found } satisfies GetClassResponse);
  } catch (error) {
    return databaseUnavailable("classes", error);
  }
}
