import { callApi, type ApiCall } from "@/app/call-api";
import { UploadSegmentResponse } from "@/contracts/segments";
import type { PendingChunk } from "./pending-chunks";
import { uploadFailureOf, type UploadOutcome } from "./upload-queue";

/** Over two minutes of 64 kbps audio on a slow connection; a stuck upload is abandoned and retried after this. */
const UPLOAD_TIMEOUT_MS = 75_000;

export function sendChunk(chunk: PendingChunk): Promise<ApiCall<UploadSegmentResponse>> {
  const form = new FormData();
  form.set("audio", chunk.audio, `chunk-${chunk.position}`);
  form.set("position", String(chunk.position));
  form.set("startMs", String(chunk.startMs));
  form.set("endMs", String(chunk.endMs));
  return callApi(
    `/api/lectures/${chunk.lectureId}/segments`,
    { method: "POST", body: form, signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS) },
    UploadSegmentResponse,
    "report",
  );
}

export function uploadOutcomeOf(sent: ApiCall<UploadSegmentResponse>): UploadOutcome {
  return sent.ok
    ? { ok: true, transcription: sent.data.transcription }
    : { ok: false, failure: uploadFailureOf(sent.failure.status), message: sent.failure.message };
}
