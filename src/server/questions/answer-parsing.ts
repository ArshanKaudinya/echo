import { z } from "zod";
import { MAX_ANSWER_REFERENCES } from "@/contracts/enums";
import { NO_ANSWER_MARKER } from "./answer-prompts";

const ModelClassAnswer = z.object({ answer: z.string(), segments: z.array(z.string()) });
const ModelTextbookAnswer = z.object({ answer: z.string() });

export type ParsedClassAnswer<Segment> =
  | { kind: "answered"; text: string; segments: Segment[] }
  | { kind: "none" }
  | { kind: "malformed" };

export function parseClassAnswer<Segment>(
  raw: string,
  segmentsByLabel: ReadonlyMap<string, Segment>,
): ParsedClassAnswer<Segment> {
  const parsed = ModelClassAnswer.safeParse(parseJson(raw));
  if (!parsed.success) return { kind: "malformed" };

  const text = parsed.data.answer.trim();
  if (text === "" || text === NO_ANSWER_MARKER) return { kind: "none" };

  const usedSegments = [...new Set(parsed.data.segments)]
    .flatMap((label) => {
      const segment = segmentsByLabel.get(label);
      return segment === undefined ? [] : [segment];
    })
    .slice(0, MAX_ANSWER_REFERENCES);
  if (usedSegments.length === 0) return { kind: "none" };
  return { kind: "answered", text, segments: usedSegments };
}

/** The answer text, or null when the reply is not the expected JSON or the answer is empty. */
export function parseTextbookAnswer(raw: string): string | null {
  const parsed = ModelTextbookAnswer.safeParse(parseJson(raw));
  if (!parsed.success) return null;
  const text = parsed.data.answer.trim();
  return text === "" ? null : text;
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}
