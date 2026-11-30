import { Id } from "@/contracts/common";
import { AskAboutLectureRequest, type MyQuestionResponse } from "@/contracts/student";
import { getEmbeddings, getLanguageModel } from "@/server/adapters";
import { getSession } from "@/server/auth/session";
import { routeDeadline, type Deadline } from "@/server/deadline";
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
import {
  findLinesAround,
  findNearestLectureLines,
  lectureHasLines,
  lectureHasUncaptionedParts,
} from "@/server/questions/lecture-retrieval";
import { findMyQuestionByRequest, findParentQuestion, saveLectureQuestion } from "@/server/questions/my-questions";
import { findPreferences } from "@/server/users/preferences";

export const maxDuration = 60;

const LECTURE_NOT_FOUND = "That lecture doesn't exist.";

export async function POST(request: Request, { params }: RouteContext<"/api/lectures/[lectureId]/questions">) {
  const startedAt = performance.now();
  const deadline = routeDeadline();
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to ask Echo.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can ask Echo.");

  const { lectureId } = await params;
  if (!Id.safeParse(lectureId).success) return apiError(404, "not_found", LECTURE_NOT_FOUND);

  const body = AskAboutLectureRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Type or say a question first.");

  const { deps, serverTiming } = timedDependencies(deadline);
  let outcome: AskAboutLectureOutcome;
  try {
    const [lecture, preferences] = await Promise.all([findLecture(lectureId, user), findPreferences(user.userId)]);
    if (!lecture) return apiError(404, "not_found", LECTURE_NOT_FOUND);

    const retried = await findMyQuestionByRequest(user.userId, body.data.requestId);
    if (retried) return Response.json({ question: retried } satisfies MyQuestionResponse);

    const limited = await enforceRateLimit("question", user.userId);
    if (limited) return limited;

    outcome = await askAboutLecture(deps, {
      lecture: { id: lecture.id, classId: lecture.classId, topic: lecture.topic },
      studentId: user.userId,
      requestId: body.data.requestId,
      heardText: body.data.heardText,
      finalText: body.data.text,
      contextLineId: body.data.contextLineId,
      followUpOf: body.data.followUpOf,
      answerLanguage: preferences.answerLanguage,
    });
  } catch (error) {
    return failureResponse("questions", error);
  }

  const response = outcome.ok
    ? Response.json({ question: outcome.question } satisfies MyQuestionResponse, { status: outcome.created ? 201 : 200 })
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
    case "parent_question_not_found":
      return apiError(404, "not_found", "That question isn't one of yours about this lecture.");
    case "follow_up_context_changed":
      return apiError(400, "invalid_request", "A follow-up is asked from the same line as its question.");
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
function timedDependencies(deadline: Deadline): { deps: AskAboutLectureDependencies; serverTiming(totalMs: number): string } {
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

  const embeddings = getEmbeddings(deadline);
  const languageModel = getLanguageModel(deadline);
  return {
    deps: {
      embeddings: { embed: timed("embed", embeddings.embed.bind(embeddings)) },
      languageModel: { complete: timed("llm", languageModel.complete.bind(languageModel)) },
      lectureHasLines: timed("retrieve", lectureHasLines),
      lectureHasUncaptionedParts: timed("retrieve", lectureHasUncaptionedParts),
      findNearestLectureLines: timed("retrieve", findNearestLectureLines),
      findLinesAround: timed("retrieve", findLinesAround),
      findParentQuestion,
      saveLectureQuestion,
      findMyQuestionByRequest,
    },
    serverTiming: (totalMs) => formatServerTiming({ ...durationsMs, total: totalMs }),
  };
}
