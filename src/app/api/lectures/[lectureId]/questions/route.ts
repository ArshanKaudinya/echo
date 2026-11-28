import { Id } from "@/contracts/common";
import type { ListReviewedQuestionsResponse } from "@/contracts/questions";
import { AskAboutLectureRequest, type MyQuestionResponse } from "@/contracts/student";
import { getEmbeddings, getLanguageModel } from "@/server/adapters";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";
import { formatServerTiming } from "@/server/http/server-timing";
import { findLecture } from "@/server/lectures/lectures";
import {
  askAboutLecture,
  type AiService,
  type AskAboutLectureDependencies,
  type AskAboutLectureFailure,
  type AskAboutLectureOutcome,
} from "@/server/questions/ask-about-lecture";
import { findLinesAround, findNearestLectureLines } from "@/server/questions/lecture-retrieval";
import { saveLectureQuestion } from "@/server/questions/my-questions";
import { listReviewedQuestions } from "@/server/questions/reviewed-questions";
import { findPreferences } from "@/server/users/preferences";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function GET(_request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/questions">) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to see Echo's answers.");
  if (user.role !== "teacher") return apiError(403, "forbidden", "Only teachers can review Echo's answers.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  try {
    const lecture = await findLecture(lectureId, user);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);
    return Response.json({ questions: await listReviewedQuestions(lecture.id) } satisfies ListReviewedQuestionsResponse);
  } catch (error) {
    return failureResponse("questions", error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/questions">) {
  const startedAt = performance.now();
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to ask Echo.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can ask Echo.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const { deps, serverTiming } = timedDependencies();
  let outcome: AskAboutLectureOutcome;
  try {
    const [lecture, preferences] = await Promise.all([findLecture(lectureId, user), findPreferences(user.userId)]);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);

    const limited = await enforceRateLimit("question", user.userId);
    if (limited) return limited;

    const body = AskAboutLectureRequest.safeParse(await request.json().catch(() => null));
    if (!body.success) return apiError(400, "invalid_request", "Type or say a question first.");

    outcome = await askAboutLecture(deps, {
      lecture: { id: lecture.id, classId: lecture.classId, topic: lecture.topic },
      studentId: user.userId,
      heardText: body.data.heardText,
      finalText: body.data.text,
      contextLineId: body.data.contextLineId,
      answerLanguage: preferences.answerLanguage,
    });
  } catch (error) {
    return failureResponse("questions", error);
  }

  const response = outcome.ok
    ? Response.json({ question: outcome.question } satisfies MyQuestionResponse, { status: 201 })
    : failureResponseFor(outcome.failure);
  response.headers.set("Server-Timing", serverTiming(performance.now() - startedAt));
  return response;
}

const SERVICE_NAMES: Record<AiService, string> = {
  embeddings: "Embeddings",
  language_model: "Language-model",
};

function failureResponseFor(failure: AskAboutLectureFailure): Response {
  switch (failure.reason) {
    case "context_line_not_found":
      return apiError(404, "not_found", "That line isn't part of this lecture.");
    case "key_not_set":
      return apiError(
        503,
        "key_not_set",
        `${SERVICE_NAMES[failure.service]} key not set (${failure.missing.join(", ")}). Echo can't answer until it is added.`,
      );
    case "provider_error":
      console.error(`[questions] ${failure.service} failed: ${failure.message}`);
      return apiError(502, "provider_error", "Echo couldn't get an answer right now. Please try again.");
  }
}

/** The live dependencies, each phase's calls summed for a `Server-Timing` header. */
function timedDependencies(): { deps: AskAboutLectureDependencies; serverTiming(totalMs: number): string } {
  const durationsMs = { embed: 0, retrieve: 0, llm: 0 };
  const timed =
    <Args extends unknown[], Result>(phase: keyof typeof durationsMs, work: (...args: Args) => Promise<Result>) =>
    async (...args: Args): Promise<Result> => {
      const start = performance.now();
      try {
        return await work(...args);
      } finally {
        durationsMs[phase] += performance.now() - start;
      }
    };

  const embeddings = getEmbeddings();
  const languageModel = getLanguageModel();
  return {
    deps: {
      embeddings: { embed: timed("embed", embeddings.embed.bind(embeddings)) },
      languageModel: { complete: timed("llm", languageModel.complete.bind(languageModel)) },
      findNearestLectureLines: timed("retrieve", findNearestLectureLines),
      findLinesAround: timed("retrieve", findLinesAround),
      saveLectureQuestion,
    },
    serverTiming: (totalMs) => formatServerTiming({ ...durationsMs, total: totalMs }),
  };
}
