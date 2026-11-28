import { DoubtResponse, type PostDoubtRequest } from "@/contracts/doubts";
import { GetLectureResponse } from "@/contracts/lectures";
import {
  AskQuestionResponse,
  TextbookAnswerResponse,
  TranscribeQuestionResponse,
  type AskQuestionRequest,
} from "@/contracts/questions";
import { callApi, jsonPost } from "@/app/call-api";

export function transcribeQuestion(classId: string, audio: Blob) {
  const form = new FormData();
  form.append("audio", audio, "question");
  return callApi(`/api/classes/${classId}/questions/transcribe`, { method: "POST", body: form }, TranscribeQuestionResponse);
}

export function askQuestion(classId: string, request: AskQuestionRequest) {
  return callApi(`/api/classes/${classId}/questions`, jsonPost(request), AskQuestionResponse);
}

export function requestTextbookAnswer(questionId: string) {
  return callApi(`/api/questions/${questionId}/textbook`, { method: "POST" }, TextbookAnswerResponse);
}

export function fetchLecture(lectureId: string) {
  return callApi(`/api/lectures/${lectureId}`, { method: "GET" }, GetLectureResponse);
}

export function postDoubt(classId: string, questionId: string) {
  return callApi(
    `/api/classes/${classId}/doubts`,
    jsonPost({ questionId } satisfies PostDoubtRequest),
    DoubtResponse,
  );
}
