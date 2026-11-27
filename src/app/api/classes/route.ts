import { CreateClassRequest, type CreateClassResponse, type ListClassesResponse } from "@/contracts/classes";
import { getSession } from "@/server/auth/session";
import { createClass, listClasses } from "@/server/classes/classes";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";

export async function GET() {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see your classes.");

  try {
    return Response.json({ classes: await listClasses(user) } satisfies ListClassesResponse);
  } catch (error) {
    return databaseUnavailable("classes", error);
  }
}

export async function POST(request: Request) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to create a class.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can create classes.");

  const body = CreateClassRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Give the class a name of up to 80 characters.");

  try {
    const created = await createClass(user, body.data.name);
    return Response.json({ class: created } satisfies CreateClassResponse, { status: 201 });
  } catch (error) {
    return databaseUnavailable("classes", error);
  }
}
