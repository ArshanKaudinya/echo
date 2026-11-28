/** Joins class names, skipping falsy parts. Building blocks accept `className` for layout only (docs/FRONTEND.md §2). */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
