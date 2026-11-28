import { z } from "zod";

const ModelLineAnswer = z.object({ answer: z.string(), line: z.unknown().optional() });

export type ParsedLineAnswer<Line> = { kind: "answered"; text: string; line: Line | null } | { kind: "malformed" };

/**
 * Tolerates text around the JSON object. A missing, null or unknown line label means no cited line; an empty answer
 * is malformed.
 */
export function parseLineAnswer<Line>(raw: string, linesByLabel: ReadonlyMap<string, Line>): ParsedLineAnswer<Line> {
  const parsed = ModelLineAnswer.safeParse(parseJsonObject(raw));
  if (!parsed.success) return { kind: "malformed" };

  const text = parsed.data.answer.trim();
  if (text === "") return { kind: "malformed" };

  const label = parsed.data.line;
  return { kind: "answered", text, line: typeof label === "string" ? (linesByLabel.get(label.trim()) ?? null) : null };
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
