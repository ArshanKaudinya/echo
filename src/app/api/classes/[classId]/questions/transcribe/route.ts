import type { TranscribeQuestionResponse } from "@/contracts/questions";
import { getSpeechToText } from "@/server/adapters";
import { listClassTerms } from "@/server/glossary/glossary-store";
import { correctTranscript, selectKeyTerms } from "@/server/glossary/match-glossary";
import { apiError } from "@/server/http/api-error";
import { checkAudioUpload, isUploadWithinLimit } from "@/server/http/audio-upload";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { authorizeClassStudent } from "@/server/questions/student-access";
import { findHomeLanguage } from "@/server/users/profile";

export const maxDuration = 60;

const AUDIO_PROBLEMS = {
  not_audio: "That file isn't a supported audio recording.",
  empty: "Send the recorded question as the audio file.",
  too_large: "That recording is too long. Ask a shorter question.",
} as const;

export async function POST(request: Request, { params }: RouteContext<"/api/classes/[classId]/questions/transcribe">) {
  const startedAt = performance.now();
  const { classId } = await params;
  const access = await authorizeClassStudent(classId);
  if (!access.ok) return access.response;
  const limited = await enforceRateLimit("transcription", access.student.userId);
  if (limited) return limited;

  if (!isUploadWithinLimit(request)) return apiError(413, "invalid_request", AUDIO_PROBLEMS.too_large);
  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File)) return apiError(400, "invalid_request", AUDIO_PROBLEMS.empty);
  const check = checkAudioUpload(audio);
  if (!check.ok) return apiError(check.problem === "too_large" ? 413 : 400, "invalid_request", AUDIO_PROBLEMS[check.problem]);

  let homeLanguage, glossary;
  try {
    [homeLanguage, glossary] = await Promise.all([findHomeLanguage(access.student.userId), listClassTerms(classId)]);
  } catch (error) {
    return failureResponse("questions", error);
  }

  const sttStartedAt = performance.now();
  const transcript = await getSpeechToText().transcribe(
    { bytes: new Uint8Array(await audio.arrayBuffer()), contentType: check.contentType },
    { languageHints: homeLanguage ? [homeLanguage] : [], keyTerms: selectKeyTerms(glossary) },
  );
  const sttMs = performance.now() - sttStartedAt;
  if (!transcript.ok) {
    if (transcript.reason === "key_not_set") {
      return apiError(503, "key_not_set", `Speech-to-text key not set (${transcript.missing.join(", ")}).`);
    }
    console.error(`[questions] speech-to-text failed: ${transcript.message}`);
    return apiError(502, "provider_error", "Echo couldn't process that recording. Please try again.");
  }

  const heardText = transcript.value.text.trim();
  const { correctedText, ambiguity } = correctTranscript(heardText, glossary);
  return Response.json(
    {
      heardText,
      correctedText,
      detectedLanguages: [...transcript.value.detectedLanguages],
      ambiguity,
    } satisfies TranscribeQuestionResponse,
    { headers: { "Server-Timing": serverTiming({ stt: sttMs, total: performance.now() - startedAt }) } },
  );
}

function serverTiming(durations: Record<string, number>): string {
  return Object.entries(durations)
    .map(([name, ms]) => `${name};dur=${ms.toFixed(1)}`)
    .join(", ");
}
