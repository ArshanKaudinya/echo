import "server-only";
import type { StartHereMoment } from "@/contracts/moments";
import type { StudentLectureView } from "@/contracts/student";
import { listClassDoubts } from "@/server/doubts/class-doubts";
import { listKeyMoments } from "@/server/lectures/key-moments";
import { countAsksByLine } from "@/server/lectures/line-ask-counts";
import { listLectureLines } from "@/server/lectures/transcript-lines";
import { getStudentPractice } from "@/server/practice/practice-attempts";
import { listMyQuestions } from "@/server/questions/my-questions";
import { listAudioChunks } from "./audio-chunks";
import { markOpened } from "./progress";
import { findStudentLecture } from "./student-lectures";

/** Everything the student lecture screen shows; null when the lecture isn't published or the student isn't a member. */
export async function getStudentLectureView(lectureId: string, studentId: string): Promise<StudentLectureView | null> {
  const lecture = await findStudentLecture(lectureId, studentId);
  if (!lecture) return null;

  const [lines, askCounts, audio, myQuestions, classDoubts, practice, moments] = await Promise.all([
    listLectureLines(lectureId),
    countAsksByLine(lectureId),
    listAudioChunks(lectureId),
    listMyQuestions(studentId, { lectureId }),
    listClassDoubts(lectureId, studentId),
    getStudentPractice(lectureId, studentId),
    listKeyMoments(lectureId),
    markOpened(studentId, lectureId),
  ]);
  const keyMoments = moments.filter((moment): moment is StartHereMoment => moment.title !== null);
  return { lecture, lines, askCounts, audio, myQuestions, classDoubts, practice, keyMoments };
}
