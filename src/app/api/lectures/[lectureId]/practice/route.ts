import { Id } from "@/contracts/common";
import { PracticePutRequest, type PracticePutResponse } from "@/contracts/teacher";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { deletePracticeQuestion, savePracticeQuestion } from "@/server/practice/practice-questions";

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

type PracticeContext = RouteContext<"/api/lectures/[lectureId]/practice">;

export async function PUT(request: Request, { params }: PracticeContext) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to set a practice question.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can set a practice question.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const body = PracticePutRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "invalid_request", "Write a question of up to 1,000 characters and an answer of up to 2,000.");
  }

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const saved = await savePracticeQuestion(lecture.id, { question: body.data.question, answer: body.data.answer });
    return Response.json(saved satisfies PracticePutResponse);
  } catch (error) {
    return failureResponse("practice", error);
  }
}

export async function DELETE(_request: Request, { params }: PracticeContext) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to delete a practice question.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can delete a practice question.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    await deletePracticeQuestion(lecture.id);
    return new Response(null, { status: 204 });
  } catch (error) {
    return failureResponse("practice", error);
  }
}
