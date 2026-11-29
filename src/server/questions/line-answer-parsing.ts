import { z } from "zod";

const ModelLineAnswer = z.object({ answer: z.string(), line: z.unknown().optional() });

export type ParsedLineAnswer<Line> =
  | { kind: "cited"; text: string; line: Line }
  | { kind: "not_covered" }
  | { kind: "malformed" };

/**
 * Tolerates text around the JSON object. Only a label naming one of the given lines is a citation: a missing, null,
 * unknown or non-string label means the lecture does not cover the question, and the model's text is then discarded.
 */
export function parseLineAnswer<Line>(raw: string, linesByLabel: ReadonlyMap<string, Line>): ParsedLineAnswer<Line> {
  const parsed = ModelLineAnswer.safeParse(parseJsonObject(raw));
  if (!parsed.success) return { kind: "malformed" };

  const label = parsed.data.line;
  const line = typeof label === "string" ? linesByLabel.get(label.trim()) : undefined;
  if (line === undefined) return { kind: "not_covered" };

  const text = parsed.data.answer.trim();
  return text === "" ? { kind: "malformed" } : { kind: "cited", text, line };
}

function parseJsonObject(raw: string): unknown {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end < start) return undefined;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return undefined;
  }
}
