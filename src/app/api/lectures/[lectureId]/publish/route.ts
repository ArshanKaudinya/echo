import { after } from "next/server";
import { Id } from "@/contracts/common";
import { PublishLectureRequest, type Lecture, type LectureResponse } from "@/contracts/lectures";
import type { LectureCoverage } from "@/contracts/teacher";
import { getSession } from "@/server/auth/session";
import { routeDeadline } from "@/server/deadline";
import { buildLectureGlossary } from "@/server/glossary/build-lecture-glossary";
import { glossaryDependencies } from "@/server/glossary/glossary-dependencies";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { publishLecture } from "@/server/lectures/publish-lecture";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/publish">) {
  const deadline = routeDeadline();
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to publish this lecture.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can publish a lecture.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const body = PublishLectureRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Say whether the teacher accepted any gaps, as `acceptGaps`.");

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    const limited = await enforceRateLimit("teacherModelCall", user.userId);
    if (limited) return limited;

    const outcome = await publishLecture(lecture, { acceptGaps: body.data.acceptGaps, deadline });
    if (outcome.ok) {
      after(() => learnGlossary(outcome.lecture));
      return Response.json({ lecture: outcome.lecture } satisfies LectureResponse);
    }
    switch (outcome.reason) {
      case "still_recording":
        return apiError(409, "conflict", "End the class before publishing it.");
      case "empty_lecture":
        return apiError(409, "conflict", "This lecture has no recorded audio to share.");
      case "recording_has_gaps":
        return apiError(409, "conflict", gapsMessage(outcome.coverage));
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

/** e.g. "This recording has 1 part missing and 2 parts without captions. Confirm the gaps to share it anyway." */
function gapsMessage({ missingPositions, failedParts }: LectureCoverage): string {
  const parts = (count: number) => `${count} ${count === 1 ? "part" : "parts"}`;
  const gaps = [
    missingPositions.length > 0 ? `${parts(missingPositions.length)} missing` : null,
    failedParts > 0 ? `${parts(failedParts)} without captions` : null,
  ].filter((gap) => gap !== null);
  return `This recording has ${gaps.join(" and ")}. Confirm the gaps to share it anyway.`;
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
