import { Id } from "@/contracts/common";
import { UpdateFaqRequest, type FaqResponse } from "@/contracts/faqs";
import { getSession } from "@/server/auth/session";
import { deleteOwnedFaq, updateOwnedFaq } from "@/server/faqs/faq-store";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const FAQ_NOT_FOUND = "That FAQ doesn't exist.";

export async function PATCH(request: Request, { params }: RouteContext<"/api/faqs/[faqId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to edit an FAQ.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can edit FAQs.");

  const { faqId } = await params;
  if (!Id.safeParse(faqId).success) return apiError(404, "not_found", FAQ_NOT_FOUND);

  const body = UpdateFaqRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "invalid_request", "Write a question of up to 500 characters and an answer of up to 2000.");
  }

  try {
    const faq = await updateOwnedFaq(faqId, user.userId, body.data);
    if (!faq) return apiError(404, "not_found", FAQ_NOT_FOUND);
    return Response.json({ faq } satisfies FaqResponse);
  } catch (error) {
    return failureResponse("faqs", error);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/faqs/[faqId]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to delete an FAQ.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can delete FAQs.");

  const { faqId } = await params;
  if (!Id.safeParse(faqId).success) return apiError(404, "not_found", FAQ_NOT_FOUND);

  try {
    if (!(await deleteOwnedFaq(faqId, user.userId))) return apiError(404, "not_found", FAQ_NOT_FOUND);
    return new Response(null, { status: 204 });
  } catch (error) {
    return failureResponse("faqs", error);
  }
}
