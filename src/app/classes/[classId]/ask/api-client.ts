import type { z } from "zod";
import { ApiError, type ApiErrorCode } from "@/contracts/common";
import { GetLectureResponse } from "@/contracts/lectures";
import {
  AskQuestionResponse,
  TextbookAnswerResponse,
  TranscribeQuestionResponse,
  type AskQuestionRequest,
} from "@/contracts/questions";

export interface ApiFailure {
  code: ApiErrorCode | "offline" | "unexpected_response";
  message: string;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

export function transcribeQuestion(classId: string, audio: Blob) {
  const form = new FormData();
  form.append("audio", audio, "question");
  return requestJson(
    `/api/classes/${classId}/questions/transcribe`,
    { method: "POST", body: form },
    TranscribeQuestionResponse,
  );
}

export function askQuestion(classId: string, request: AskQuestionRequest) {
  return requestJson(
    `/api/classes/${classId}/questions`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) },
    AskQuestionResponse,
  );
}

export function requestTextbookAnswer(questionId: string) {
  return requestJson(`/api/questions/${questionId}/textbook`, { method: "POST" }, TextbookAnswerResponse);
}

export function fetchLecture(lectureId: string) {
  return requestJson(`/api/lectures/${lectureId}`, { method: "GET" }, GetLectureResponse);
}

async function requestJson<T>(url: string, init: RequestInit, schema: z.ZodType<T>): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    return {
      ok: false,
      failure: { code: "offline", message: "You seem to be offline. Check your connection and try again." },
    };
  }

  const body: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const parsed = schema.safeParse(body);
    if (parsed.success) return { ok: true, data: parsed.data };
  } else {
    const error = ApiError.safeParse(body);
    if (error.success) return { ok: false, failure: error.data.error };
  }
  return {
    ok: false,
    failure: { code: "unexpected_response", message: "Echo got an unexpected reply. Please try again." },
  };
}
