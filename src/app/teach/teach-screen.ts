export type TeachScreen = "home" | "newClass" | "classPage" | "lecture" | "record";

/** Which screen under `/teach` a pathname opens. */
export function teachScreenOf(pathname: string): TeachScreen {
  const [, , classId, section] = pathname.split("/");
  if (!classId) return "home";
  if (classId === "new") return "newClass";
  if (section === "lectures") return "lecture";
  if (section === "record") return "record";
  return "classPage";
}
