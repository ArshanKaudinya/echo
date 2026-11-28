import type { ClassSummary } from "@/contracts/classes";
import type { StudentLectureSummary } from "@/contracts/student";
import { continueCandidate, lectureProgress } from "./[classId]/lecture-progress";

export type ClassCardData = {
  classInfo: Pick<ClassSummary, "id" | "name" | "subject" | "teacherName">;
  lectureCount: number;
  newCount: number;
  candidate: StudentLectureSummary | null;
};

/** One card per class, in the classes' order. Expects lectures newest first, as `continueCandidate` does. */
export function buildClassCards(
  classes: readonly ClassSummary[],
  lectures: readonly StudentLectureSummary[],
): ClassCardData[] {
  return classes.map(({ id, name, subject, teacherName }) => {
    const classLectures = lectures.filter((lecture) => lecture.classId === id);
    return {
      classInfo: { id, name, subject, teacherName },
      lectureCount: classLectures.length,
      newCount: classLectures.filter((lecture) => lectureProgress(lecture) === "new").length,
      candidate: continueCandidate(classLectures),
    };
  });
}
