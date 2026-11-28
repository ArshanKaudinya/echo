import { Id } from "@/contracts/common";
import { StartLectureRequest, type LectureResponse } from "@/contracts/lectures";
import { getSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { startLecture } from "@/server/lectures/lectures";

const CLASS_NOT_FOUND = "That class doesn't exist.";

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
    return failureResponse("lectures", error);
  }
}
