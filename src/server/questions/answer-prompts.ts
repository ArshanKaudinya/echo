import type { ChatMessage, CompletionRequest } from "@/contracts/adapters";
import { MAX_ANSWER_REFERENCES, MAX_ANSWER_WORDS, type FollowUpKind } from "@/contracts/enums";
import type { RetrievedSegment } from "./retrieval";

export const NO_ANSWER_MARKER = "NONE";

const FOLLOW_UP_REQUESTS: Record<FollowUpKind, string> = {
  simpler: "Explain your previous answer more simply.",
  example: "Give one concrete example of your previous answer.",
  deeper: "Go one level deeper than your previous answer.",
};

const PERSONA = "You are Echo, a friendly tutor for Indian school students.";

const ANSWER_STYLE = [
  `- Use at most ${MAX_ANSWER_WORDS} words.`,
  "- Match the language of the student's original question exactly: a question in English gets an answer in English; a question that mixes English with another language (such as Hinglish) gets an answer in the same mix and script. Keep technical terms in English.",
  "- Do not greet the student; answer directly.",
].join("\n");

/** An earlier question in the conversation and the answer Echo gave, if any. */
export interface ConversationTurn {
  finalText: string;
  answer: string | null;
}

export function studentRequestText(finalText: string, followUp: FollowUpKind | null): string {
  return followUp ? FOLLOW_UP_REQUESTS[followUp] : finalText;
}

/** Generous for a 60-word JSON reply, because thinking tokens count towards it too. */
const ANSWER_MAX_OUTPUT_TOKENS = 1024;

export function labelSegments(segments: readonly RetrievedSegment[]): Map<string, RetrievedSegment> {
  return new Map(segments.map((segment, index) => [`S${index + 1}`, segment]));
}

export function buildClassAnswerRequest(
  earlierTurns: readonly ConversationTurn[],
  studentRequest: string,
  segmentsByLabel: ReadonlyMap<string, RetrievedSegment>,
): CompletionRequest {
  const labels = [...segmentsByLabel.keys()];
  const segmentLines = [...segmentsByLabel].map(
    ([label, segment]) => `[${label}] (${segment.reference.lectureTopic}) ${segment.text}`,
  );

  return {
    instructions: [
      PERSONA,
      "Answer only from the class segments in the student's latest message; they come from their teacher's lectures.",
      ANSWER_STYLE,
      `- In "segments", list the labels of the segments you used, most relevant first, at most ${MAX_ANSWER_REFERENCES}.`,
      `- If the segments do not answer it, set "answer" to "${NO_ANSWER_MARKER}" and "segments" to [].`,
    ].join("\n"),
    messages: [
      ...conversationMessages(earlierTurns),
      { role: "user", content: `Class segments:\n${segmentLines.join("\n")}\n\nStudent: ${studentRequest}` },
    ],
    maxOutputTokens: ANSWER_MAX_OUTPUT_TOKENS,
    jsonSchema: {
      type: "object",
      properties: {
        answer: { type: "string" },
        segments: { type: "array", items: { type: "string", enum: labels } },
      },
      required: ["answer", "segments"],
    },
  };
}

export function buildTextbookAnswerRequest(
  earlierTurns: readonly ConversationTurn[],
  studentRequest: string,
): CompletionRequest {
  return {
    instructions: [
      PERSONA,
      "This was not covered in the student's class, so answer from standard school textbook knowledge.",
      ANSWER_STYLE,
    ].join("\n"),
    messages: [...conversationMessages(earlierTurns), { role: "user", content: `Student: ${studentRequest}` }],
    maxOutputTokens: ANSWER_MAX_OUTPUT_TOKENS,
    jsonSchema: {
      type: "object",
      properties: { answer: { type: "string" } },
      required: ["answer"],
    },
  };
}

function conversationMessages(turns: readonly ConversationTurn[]): ChatMessage[] {
  return turns.flatMap((turn): ChatMessage[] => [
    { role: "user", content: `Student: ${turn.finalText}` },
    ...(turn.answer === null ? [] : [{ role: "assistant" as const, content: turn.answer }]),
  ]);
}
