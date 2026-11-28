import { Id } from "@/contracts/common";
import type { BuildGlossaryResponse } from "@/contracts/glossary";
import { getSession } from "@/server/auth/session";
import { buildLectureGlossary } from "@/server/glossary/build-lecture-glossary";
import { glossaryDependencies } from "@/server/glossary/glossary-dependencies";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/glossary">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to build this lecture's glossary.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can build a lecture's glossary.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    if (lecture.status !== "published") return apiError(409, "conflict", "Publish the lecture first.");
    const limited = await enforceRateLimit("teacherModelCall", user.userId);
    if (limited) return limited;

    const outcome = await buildLectureGlossary(glossaryDependencies(), lecture);
    if (outcome.ok) return Response.json({ terms: outcome.terms } satisfies BuildGlossaryResponse);
    if (outcome.reason === "key_not_set") {
      return apiError(
        503,
        "key_not_set",
        `Language-model key not set (${outcome.missing.join(", ")}), so Echo can't learn this lecture's terms yet.`,
      );
    }
    console.error(`[glossary] building lecture ${lecture.id} failed: ${outcome.message}`);
    return apiError(502, "provider_error", "Echo couldn't learn this lecture's terms. Please try again.");
  } catch (error) {
    return failureResponse("glossary", error);
  }
}
