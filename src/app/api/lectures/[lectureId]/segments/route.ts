import { after } from "next/server";
import { Id } from "@/contracts/common";
import { UploadSegmentFields, type UploadSegmentResponse } from "@/contracts/segments";
import { getSession } from "@/server/auth/session";
import { routeDeadline } from "@/server/deadline";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { checkAudioUpload, isUploadWithinLimit, MAX_AUDIO_UPLOAD_BYTES } from "@/server/http/audio-upload";
import { failureResponse } from "@/server/http/route-failure";
import { findLecture } from "@/server/lectures/lectures";
import { AudioSaveError, uploadSegment } from "@/server/lectures/upload-segment";
import { drainStorageDeletionsInBackground } from "@/server/storage/deletion-queue";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

const AUDIO_PROBLEMS = {
  not_audio: "That file isn't a supported audio recording.",
  empty: "That recording is empty.",
  too_large: `That recording is over ${MAX_AUDIO_UPLOAD_BYTES / 1_000_000} MB.`,
} as const;

export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/segments">) {
  const deadline = routeDeadline();
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to record a class.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can record a class.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  if (!isUploadWithinLimit(request)) {
    return apiError(413, "invalid_request", AUDIO_PROBLEMS.too_large);
  }
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!form || !(audio instanceof File)) return apiError(400, "invalid_request", "Send the recording as `audio`.");

  const fields = UploadSegmentFields.safeParse({
    position: nonEmptyText(form, "position"),
    startMs: nonEmptyText(form, "startMs"),
    endMs: nonEmptyText(form, "endMs"),
  });
  if (!fields.success || fields.data.endMs < fields.data.startMs) {
    return apiError(400, "invalid_request", "Send a position, startMs and endMs, with endMs not before startMs.");
  }

  const check = checkAudioUpload(audio);
  if (!check.ok) return apiError(check.problem === "too_large" ? 413 : 400, "invalid_request", AUDIO_PROBLEMS[check.problem]);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    if (lecture.status === "published") return apiError(409, "conflict", "This lecture is already published.");
    const limited = await enforceRateLimit("segmentUpload", `${user.userId}:${lectureId}`);
    if (limited) return limited;

    after(drainStorageDeletionsInBackground);
    const outcome = await uploadSegment(lecture, fields.data, {
      bytes: new Uint8Array(await audio.arrayBuffer()),
      contentType: check.contentType,
      extension: check.extension,
    }, deadline);
    if (!outcome.ok) return apiError(409, "conflict", "This lecture is already published.");
    const { segment, lines } = outcome;
    return Response.json({ segment, transcription: segment.transcription, lines } satisfies UploadSegmentResponse);
  } catch (error) {
    if (error instanceof AudioSaveError) {
      console.error("[segments] audio storage failed", error);
      return apiError(502, "provider_error", "Couldn't save the recording to storage.");
    }
    return failureResponse("segments", error);
  }
}

function nonEmptyText(form: FormData, name: string): string | undefined {
  const value = form.get(name);
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}
