import type { ClassSummary } from "@/contracts/classes";

/** How a class is named to a person everywhere in Echo: "Science · Class 7-B", or the name alone. */
export function classLabel({ name, subject }: Pick<ClassSummary, "name" | "subject">): string {
  return subject ? `${subject} · ${name}` : name;
}
