import { Id } from "@/contracts/common";
import { StartLectureRequest, type LectureResponse, type ListLecturesResponse } from "@/contracts/lectures";
import { getSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";
import { listLectures, startLecture } from "@/server/lectures/lectures";

const CLASS_NOT_FOUND = "That class doesn't exist.";

export async function GET(_request: Request, { params }: RouteContext<"/api/classes/[classId]/lectures">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see this class's lectures.");

  const { classId } = await params;
  if (!Id.safeParse(classId).success) return apiError(404, "not_found", CLASS_NOT_FOUND);

  try {
    if (!(await findAccessibleClass(classId, user))) return apiError(404, "not_found", CLASS_NOT_FOUND);
    return Response.json({ lectures: await listLectures(classId, user) } satisfies ListLecturesResponse);
  } catch (error) {
    return databaseUnavailable("lectures", error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/classes/[classId]/lectures">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to start a class.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can start a class.");

  const { classId } = await params;
  if (!Id.safeParse(classId).success) return apiError(404, "not_found", CLASS_NOT_FOUND);

  const body = StartLectureRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Give the class a topic of up to 120 characters.");

  try {
    if (!(await findAccessibleClass(classId, user))) return apiError(404, "not_found", CLASS_NOT_FOUND);
    const lecture = await startLecture(classId, body.data.topic);
    return Response.json({ lecture } satisfies LectureResponse, { status: 201 });
  } catch (error) {
    return databaseUnavailable("lectures", error);
  }
}
