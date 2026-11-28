import { ClassCode } from "@/contracts/classes";

const PLACEHOLDER_ORIGIN = "https://echo.invalid";

/** The `?next=` target after sign-in, or null. Only `/join`, with an optional valid class code, is allowed, so `next` can never redirect off Echo. */
export function safeNextPath(next: string | string[] | undefined): string | null {
  if (typeof next !== "string" || !next.startsWith("/")) return null;

  let url: URL;
  try {
    url = new URL(next, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN || url.pathname !== "/join" || url.hash !== "") return null;

  const keys = [...url.searchParams.keys()];
  if (keys.length === 0) return "/join";
  if (keys.length > 1 || keys[0] !== "code") return null;

  const code = ClassCode.safeParse(url.searchParams.get("code"));
  return code.success ? `/join?code=${code.data}` : null;
}
