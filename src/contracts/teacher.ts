import { z } from "zod";
import { LECTURE_STATUSES } from "./enums";
import { Id, IsoDateTime } from "./common";
import { LineAskCount, TranscriptLine } from "./lines";

/** Teacher-facing shapes. No teacher contract ever carries a student's name or id. */
export const TeacherLectureSummary = z.object({
  id: Id,
  classId: Id,
  title: z.string(),
  status: z.enum(LECTURE_STATUSES),
  startedAt: IsoDateTime,
  publishedAt: IsoDateTime.nullable(),
  durationMs: z.number().int().nonnegative(),
  /** Questions students asked about this lecture */
  askCount: z.number().int().nonnegative(),
});
export type TeacherLectureSummary = z.infer<typeof TeacherLectureSummary>;

/** Server-rendered list for one class, newest first */

/** Server-rendered card on the teacher's home page; counts only, never who */
export const TeacherClassCard = z.object({
  id: Id,
  name: z.string(),
  subject: z.string().nullable(),
  code: z.string(),
  studentCount: z.number().int().nonnegative(),
  lectureCount: z.number().int().nonnegative(),
  /** Still-unclear doubts on this class's lectures that are not yet taken up in class */
  openDoubtCount: z.number().int().nonnegative(),
});
export type TeacherClassCard = z.infer<typeof TeacherClassCard>;

/** Server-rendered on the teacher's class page: the doubts behind `openDoubtCount`, most votes first; never who */
export const OpenClassDoubt = z.object({
  id: Id,
  text: z.string(),
  voteCount: z.number().int().nonnegative(),
  lectureId: Id,
  lectureTitle: z.string(),
});
export type OpenClassDoubt = z.infer<typeof OpenClassDoubt>;

export const TeacherClassDoubt = z.object({
  id: Id,
  text: z.string(),
  voteCount: z.number().int().nonnegative(),
  cleared: z.boolean(),
  createdAt: IsoDateTime,
});
export type TeacherClassDoubt = z.infer<typeof TeacherClassDoubt>;

export const TeacherLine = TranscriptLine.extend({ askCount: LineAskCount });
export type TeacherLine = z.infer<typeof TeacherLine>;

/** Server-rendered lecture detail for its teacher: Overview and Transcript tabs */
export const LectureOverview = z.object({
  lecture: TeacherLectureSummary,
  /** Students in the class who have played any of it */
  listenedCount: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  /** One value per started minute: asks in that minute plus STUCK_SPILL of each neighbour's */
  stuckByMinute: z.array(z.number().nonnegative()),
  lines: z.array(TeacherLine),
  /** Up to STUCK_TOP_MOMENTS lines, most asked first; lines nobody asked about are left out */
  topMoments: z.array(TeacherLine),
  /** Not yet taken up first, then most votes */
  classDoubts: z.array(TeacherClassDoubt),
});
export type LectureOverview = z.infer<typeof LectureOverview>;

/** PUT (take up) and DELETE (undo) /api/doubts/[doubtId]/cleared (teacher of the class) */
export const TeacherClassDoubtResponse = z.object({ doubt: TeacherClassDoubt });
export type TeacherClassDoubtResponse = z.infer<typeof TeacherClassDoubtResponse>;

/** DELETE /api/lectures/[lectureId] (teacher) → 204; discards a lecture that is not published, with its audio. */
