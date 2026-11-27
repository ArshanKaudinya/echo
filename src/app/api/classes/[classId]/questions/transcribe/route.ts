import type { TranscribeQuestionResponse } from "@/contracts/questions";
import { getSpeechToText } from "@/server/adapters";
import { apiError } from "@/server/http/api-error";
import { authorizeClassStudent } from "@/server/questions/student-access";

const MAX_QUESTION_AUDIO_BYTES = 4 * 1024 * 1024;

export async function POST(request: Request, { params }: RouteContext<"/api/classes/[classId]/questions/transcribe">) {
  const { classId } = await params;
  const access = await authorizeClassStudent(classId);
  if (!access.ok) return access.response;

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File) || audio.size === 0) {
    return apiError(400, "invalid_request", "Send the recorded question as the audio file.");
  }
  if (audio.size > MAX_QUESTION_AUDIO_BYTES) {
    return apiError(400, "invalid_request", "That recording is too long. Ask a shorter question.");
  }

  const transcript = await getSpeechToText().transcribe({
    bytes: new Uint8Array(await audio.arrayBuffer()),
    contentType: audio.type.split(";")[0] || "application/octet-stream",
  });
  if (!transcript.ok) {
    if (transcript.reason === "key_not_set") {
      return apiError(503, "key_not_set", `Speech-to-text key not set (${transcript.missing.join(", ")}).`);
    }
    console.error(`[questions] speech-to-text failed: ${transcript.message}`);
    return apiError(502, "provider_error", "Echo couldn't process that recording. Please try again.");
  }

  const heardText = transcript.value.text.trim();
  return Response.json({
    heardText,
    correctedText: heardText,
    detectedLanguages: [...transcript.value.detectedLanguages],
    ambiguity: null,
  } satisfies TranscribeQuestionResponse);
}
