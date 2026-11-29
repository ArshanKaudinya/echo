import { ClassCode } from "@/contracts/classes";
import { Id } from "@/contracts/common";

const PLACEHOLDER_ORIGIN = "https://echo.invalid";

/**
 * The `?next=` target after sign-in, or null. Only a join link (with an optional valid class code), a class page
 * or a lecture page is allowed, so `next` can never redirect off Echo.
 */
export function safeNextPath(next: string | string[] | undefined): string | null {
  if (typeof next !== "string" || !next.startsWith("/")) return null;

  let url: URL;
  try {
    url = new URL(next, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN || url.hash !== "") return null;

  if (url.pathname === "/join") return safeJoinPath(url.searchParams);
  if (url.search !== "") return null;
  return isClassOrLecturePath(url.pathname) ? url.pathname : null;
}

function safeJoinPath(query: URLSearchParams): string | null {
  const keys = [...query.keys()];
  if (keys.length === 0) return "/join";
  if (keys.length > 1 || keys[0] !== "code") return null;

  const code = ClassCode.safeParse(query.get("code"));
  return code.success ? `/join?code=${code.data}` : null;
}

function isClassOrLecturePath(pathname: string): boolean {
  const [empty, classes, classId, lectures, lectureId, ...rest] = pathname.split("/");
  if (empty !== "" || classes !== "classes" || !isId(classId) || rest.length > 0) return false;
  if (lectures === undefined) return true;
  return lectures === "lectures" && isId(lectureId);
}

function isId(segment: string | undefined): boolean {
  return Id.safeParse(segment).success;
}
