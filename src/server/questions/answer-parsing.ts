import { z } from "zod";
import { NO_ANSWER_MARKER } from "./answer-prompts";

const ModelClassAnswer = z.object({
  answer: z.string(),
  segments: z.array(z.string()),
  teacherAnswers: z.array(z.string()),
});
const ModelTextbookAnswer = z.object({ answer: z.string() });

export type ParsedClassAnswer<Segment, TeacherAnswer> =
  | { kind: "answered"; text: string; segments: Segment[]; teacherAnswers: TeacherAnswer[] }
  | { kind: "none" }
  | { kind: "malformed" };

/** Keeps the cited labels the model was given, in its order, each once. An answer citing nothing counts as none. */
export function parseClassAnswer<Segment, TeacherAnswer>(
  raw: string,
  segmentsByLabel: ReadonlyMap<string, Segment>,
  teacherAnswersByLabel: ReadonlyMap<string, TeacherAnswer>,
): ParsedClassAnswer<Segment, TeacherAnswer> {
  const parsed = ModelClassAnswer.safeParse(parseJson(raw));
  if (!parsed.success) return { kind: "malformed" };

  const text = parsed.data.answer.trim();
  if (text === "" || text === NO_ANSWER_MARKER) return { kind: "none" };

  const segments = citedSources(parsed.data.segments, segmentsByLabel);
  const teacherAnswers = citedSources(parsed.data.teacherAnswers, teacherAnswersByLabel);
  if (segments.length === 0 && teacherAnswers.length === 0) return { kind: "none" };
  return { kind: "answered", text, segments, teacherAnswers };
}

/** The answer text, or null when the reply is not the expected JSON or the answer is empty. */
export function parseTextbookAnswer(raw: string): string | null {
  const parsed = ModelTextbookAnswer.safeParse(parseJson(raw));
  if (!parsed.success) return null;
  const text = parsed.data.answer.trim();
  return text === "" ? null : text;
}

function citedSources<Source>(labels: readonly string[], sourcesByLabel: ReadonlyMap<string, Source>): Source[] {
  return [...new Set(labels)].flatMap((label) => {
    const source = sourcesByLabel.get(label);
    return source === undefined ? [] : [source];
  });
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
