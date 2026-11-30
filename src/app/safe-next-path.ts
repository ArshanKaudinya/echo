import { ClassCode } from "@/contracts/classes";
import { Id } from "@/contracts/common";

const PLACEHOLDER_ORIGIN = "https://echo.invalid";

/**
 * The `?next=` target after sign-in, or null. Only a join link (with an optional valid class code and destination),
 * a class page or a lecture page is allowed, so `next` can never redirect off Echo.
 */
export function safeNextPath(next: string | string[] | undefined): string | null {
  const url = echoUrl(next);
  if (!url) return null;
  if (url.pathname === "/join") return safeJoinPath(url.searchParams);
  return classOrLecturePath(url);
}

/** Where an invite to `classId` opens: `next` when it is that class's page or one of its lectures, else the class page. */
export function invitedClassPath(next: string | string[] | undefined, classId: string): string {
  const classPath = `/classes/${classId}`;
  const url = echoUrl(next);
  const path = url && classOrLecturePath(url);
  return path && (path === classPath || path.startsWith(`${classPath}/`)) ? path : classPath;
}

function echoUrl(next: string | string[] | null | undefined): URL | null {
  if (typeof next !== "string" || !next.startsWith("/")) return null;

  let url: URL;
  try {
    url = new URL(next, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }
  return url.origin === PLACEHOLDER_ORIGIN && url.hash === "" ? url : null;
}

function safeJoinPath(query: URLSearchParams): string | null {
  const keys = [...query.keys()].sort().join();
  if (keys === "") return "/join";
  if (keys !== "code" && keys !== "code,next") return null;

  const code = ClassCode.safeParse(query.get("code"));
  if (!code.success) return null;
  if (keys === "code") return `/join?code=${code.data}`;

  const destination = echoUrl(query.get("next"));
  const destinationPath = destination && classOrLecturePath(destination);
  return destinationPath ? `/join?code=${code.data}&next=${destinationPath}` : null;
}

function classOrLecturePath(url: URL): string | null {
  return url.search === "" && isClassOrLecturePath(url.pathname) ? url.pathname : null;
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
