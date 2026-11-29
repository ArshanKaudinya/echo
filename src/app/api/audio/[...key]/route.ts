import type { StoredAudio } from "@/contracts/adapters";
import { getAudioStorage, InvalidAudioKeyError, UnsatisfiableRangeError } from "@/server/storage";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { parseByteRange } from "@/server/http/byte-range";
import { failureResponse } from "@/server/http/route-failure";
import { canPlaySegmentAudio } from "@/server/lectures/lectures";
import { lectureIdFromAudioKey } from "@/server/lectures/segment-audio";

const RECORDING_NOT_FOUND = "That recording doesn't exist.";

export async function GET(request: Request, { params }: RouteContext<"/api/audio/[...key]">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to play class audio.");

  const key = (await params).key.join("/");
  const lectureId = lectureIdFromAudioKey(key);
  if (!lectureId) return apiError(404, "not_found", RECORDING_NOT_FOUND);
  try {
    if (!(await canPlaySegmentAudio(lectureId, key, user))) return apiError(404, "not_found", RECORDING_NOT_FOUND);
  } catch (error) {
    return failureResponse("audio", error);
  }

  const range = parseByteRange(request.headers.get("range"));

  let audio: StoredAudio | null;
  try {
    audio = await getAudioStorage().read(key, range ?? undefined);
  } catch (error) {
    if (error instanceof InvalidAudioKeyError) return apiError(400, "invalid_request", "That audio address is invalid.");
    if (error instanceof UnsatisfiableRangeError) {
      const response = apiError(416, "invalid_request", "The requested byte range is outside the recording.");
      response.headers.set("Content-Range", `bytes */${error.size}`);
      return response;
    }
    console.error("[audio] storage read failed", error);
    return apiError(502, "provider_error", "Couldn't load that recording from storage.");
  }
  if (!audio) return apiError(404, "not_found", RECORDING_NOT_FOUND);

  // Next 16.4 currently drops Content-Length from route handler responses and sends them chunked.
  const headers = new Headers({ "Accept-Ranges": "bytes", "Content-Type": audio.contentType, "Cache-Control": "private" });
  if (!audio.range) {
    headers.set("Content-Length", String(audio.size));
    return new Response(audio.body, { status: 200, headers });
  }

  const { start, end } = audio.range;
  headers.set("Content-Length", String(end - start + 1));
  headers.set("Content-Range", `bytes ${start}-${end}/${audio.size}`);
  return new Response(audio.body, { status: 206, headers });
}
