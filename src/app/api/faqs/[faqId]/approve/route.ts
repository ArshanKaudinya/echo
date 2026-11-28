import { Id } from "@/contracts/common";
import type { FaqResponse } from "@/contracts/faqs";
import { getSession } from "@/server/auth/session";
import { approveOwnedFaq } from "@/server/faqs/faq-store";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const FAQ_NOT_FOUND = "That FAQ doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/faqs/[faqId]/approve">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to approve an FAQ.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can approve FAQs.");

  const { faqId } = await params;
  if (!Id.safeParse(faqId).success) return apiError(404, "not_found", FAQ_NOT_FOUND);

  try {
    const faq = await approveOwnedFaq(faqId, user.userId);
    if (!faq) return apiError(404, "not_found", FAQ_NOT_FOUND);
    return Response.json({ faq } satisfies FaqResponse);
  } catch (error) {
    return failureResponse("faqs", error);
  }
}
