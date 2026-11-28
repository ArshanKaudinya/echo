import { Id } from "@/contracts/common";
import type { DraftFaqsResponse } from "@/contracts/faqs";
import { getLanguageModel } from "@/server/adapters";
import { getSession } from "@/server/auth/session";
import { draftLectureFaqs } from "@/server/faqs/draft-faqs";
import { loadFaqDraftMaterial, replaceDraftFaqs } from "@/server/faqs/faq-store";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/faqs/draft">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to draft FAQs.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can draft FAQs.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const limited = await enforceRateLimit("teacherModelCall", user.userId);
    if (limited) return limited;

    const outcome = await draftLectureFaqs(
      { languageModel: getLanguageModel(), loadMaterial: loadFaqDraftMaterial, replaceDrafts: replaceDraftFaqs },
      lecture.id,
    );
    if (outcome.ok) return Response.json({ faqs: outcome.faqs } satisfies DraftFaqsResponse);
    switch (outcome.reason) {
      case "too_few_questions":
        return apiError(409, "conflict", "Echo needs at least 2 student questions from this lecture to draft FAQs.");
      case "key_not_set":
        return apiError(
          503,
          "key_not_set",
          `Language-model key not set (${outcome.missing.join(", ")}), so Echo can't draft FAQs.`,
        );
      case "provider_error":
        console.error(`[faqs] drafting FAQs for lecture ${lecture.id} failed: ${outcome.message}`);
        return apiError(502, "provider_error", "Echo couldn't draft FAQs right now. Please try again.");
    }
  } catch (error) {
    return failureResponse("faqs", error);
  }
}
