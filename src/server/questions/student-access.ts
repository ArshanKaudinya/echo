import "server-only";
import { Id } from "@/contracts/common";
import type { SessionUser } from "@/contracts/session";
import { getSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";

export type StudentAccess = { ok: true; student: SessionUser } | { ok: false; response: Response };

export async function authorizeStudent(): Promise<StudentAccess> {
  const user = await getSession();
  if (!user) return { ok: false, response: apiError(401, "unauthenticated", "Sign in to ask Echo.") };
  if (user.role !== "student") {
    return { ok: false, response: apiError(403, "forbidden", "Only students can ask Echo.") };
  }
  return { ok: true, student: user };
}

export async function authorizeClassStudent(classId: string): Promise<StudentAccess> {
  const access = await authorizeStudent();
  if (!access.ok) return access;
  const notFound = { ok: false, response: apiError(404, "not_found", "That class doesn't exist.") } as const;
  if (!Id.safeParse(classId).success) return notFound;

  try {
    return (await findAccessibleClass(classId, access.student)) ? access : notFound;
  } catch (error) {
    return { ok: false, response: databaseUnavailable("questions", error) };
  }
}
