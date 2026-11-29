import { after } from "next/server";
import { Id } from "@/contracts/common";
import type { Lecture, LectureResponse } from "@/contracts/lectures";
import { getSession } from "@/server/auth/session";
import { buildLectureGlossary } from "@/server/glossary/build-lecture-glossary";
import { glossaryDependencies } from "@/server/glossary/glossary-dependencies";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { publishLecture } from "@/server/lectures/publish-lecture";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/publish">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to publish this lecture.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can publish a lecture.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const limited = await enforceRateLimit("teacherModelCall", user.userId);
    if (limited) return limited;

    const outcome = await publishLecture(lecture);
    if (outcome.ok) {
      after(() => learnGlossary(outcome.lecture));
      return Response.json({ lecture: outcome.lecture } satisfies LectureResponse);
    }
    switch (outcome.reason) {
      case "still_recording":
        return apiError(409, "conflict", "End the class before publishing it.");
      case "empty_lecture":
        return apiError(409, "conflict", "This lecture has no recorded audio to share.");
      case "key_not_set":
        return apiError(
          503,
          "key_not_set",
          `Embeddings key not set (${outcome.missing.join(", ")}), so Echo can't publish this lecture yet. It stays a draft.`,
        );
      case "provider_error":
        console.error(`[lectures] embedding lecture ${lecture.id} failed: ${outcome.message}`);
        return apiError(502, "provider_error", "Echo couldn't prepare this lecture for answers. It stays a draft; try again.");
    }
  } catch (error) {
    return failureResponse("lectures", error);
  }
}

/** Runs after the response, so a slow or failing language model never holds up or undoes publishing. */
async function learnGlossary(lecture: Lecture): Promise<void> {
  try {
    const outcome = await buildLectureGlossary(glossaryDependencies(), lecture);
    if (outcome.ok) return;
    if (outcome.reason === "key_not_set") {
      console.warn(`[glossary] skipped lecture ${lecture.id}: ${outcome.missing.join(", ")} not set`);
    } else {
      console.error(`[glossary] building lecture ${lecture.id} failed: ${outcome.message}`);
    }
  } catch (error) {
    console.error(`[glossary] building lecture ${lecture.id} failed`, error);
  }
}
