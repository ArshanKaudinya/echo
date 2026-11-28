export type ClassesScreen = "home" | "classPage" | "lecture" | "doubts";

/** Which screen under `/classes` a pathname opens. */
export function classesScreenOf(pathname: string): ClassesScreen {
  const [, , classId, section] = pathname.split("/");
  if (!classId) return "home";
  if (section === "lectures") return "lecture";
  if (section === "doubts") return "doubts";
  return "classPage";
}
