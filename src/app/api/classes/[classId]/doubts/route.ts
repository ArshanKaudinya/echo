import { Id } from "@/contracts/common";
import { PostDoubtRequest, type DoubtResponse, type DoubtWallResponse } from "@/contracts/doubts";
import { getSession } from "@/server/auth/session";
import { findAccessibleClass } from "@/server/classes/access";
import { loadDoubtWall, postDoubt } from "@/server/doubts/doubt-wall";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const CLASS_NOT_FOUND = "That class doesn't exist.";

export async function GET(_request: Request, { params }: RouteContext<"/api/classes/[classId]/doubts">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see the Doubt Wall.");

  const { classId } = await params;
  if (!Id.safeParse(classId).success) return apiError(404, "not_found", CLASS_NOT_FOUND);

  try {
    const wall = await loadDoubtWall(classId, user);
    if (!wall) return apiError(404, "not_found", CLASS_NOT_FOUND);
    return Response.json(wall satisfies DoubtWallResponse);
  } catch (error) {
    return failureResponse("doubts", error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/classes/[classId]/doubts">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to post a doubt.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can post doubts.");

  const { classId } = await params;
  if (!Id.safeParse(classId).success) return apiError(404, "not_found", CLASS_NOT_FOUND);

  const body = PostDoubtRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Choose one of your questions to post.");

  try {
    if (!(await findAccessibleClass(classId, user))) return apiError(404, "not_found", CLASS_NOT_FOUND);
    const outcome = await postDoubt(classId, user.userId, body.data.questionId);
    switch (outcome.kind) {
      case "posted":
        return Response.json({ doubt: outcome.doubt } satisfies DoubtResponse, { status: 201 });
      case "question_not_found":
        return apiError(404, "not_found", "That question doesn't exist.");
      case "follow_up":
        return apiError(409, "conflict", "Only new doubts can be posted, not follow-ups.");
      case "already_posted":
        return apiError(409, "conflict", "This doubt is already on the wall.");
    }
  } catch (error) {
    return failureResponse("doubts", error);
  }
}
