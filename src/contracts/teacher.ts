import { z } from "zod";
import { LECTURE_STATUSES } from "./enums";
import { Id, IsoDateTime } from "./common";
import { LineAskCount, LineRef, TranscriptLine } from "./lines";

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
  /** The moment it is about: the line the student asked from, else the line Echo answered from */
  line: LineRef.nullable(),
  lectureId: Id,
  lectureTitle: z.string(),
});
export type OpenClassDoubt = z.infer<typeof OpenClassDoubt>;

export const TeacherClassDoubt = z.object({
  id: Id,
  text: z.string(),
  /** The line the student asked from, else the line Echo answered from */
  line: LineRef.nullable(),
  voteCount: z.number().int().nonnegative(),
  cleared: z.boolean(),
  createdAt: IsoDateTime,
});
export type TeacherClassDoubt = z.infer<typeof TeacherClassDoubt>;

export const TeacherLine = TranscriptLine.extend({ askCount: LineAskCount });
export type TeacherLine = z.infer<typeof TeacherLine>;

export const LectureCoverage = z.object({
  parts: z.number().int().nonnegative(),
  captionedParts: z.number().int().nonnegative(),
});
export type LectureCoverage = z.infer<typeof LectureCoverage>;

/** POST /api/lectures/[lectureId]/retranscribe (teacher, unpublished lecture): transcribes failed parts again from their stored audio */
export const RetranscribeResponse = z.object({ coverage: LectureCoverage });
export type RetranscribeResponse = z.infer<typeof RetranscribeResponse>;

/** The teacher's "try a new example" question for a lecture */
export const PracticeQuestion = z.object({
  question: z.string().trim().min(1).max(1000),
  answer: z.string().trim().min(1).max(2000),
});
export type PracticeQuestion = z.infer<typeof PracticeQuestion>;

/** Counts only, never who */
export const TeacherPracticeSummary = z.object({
  practice: PracticeQuestion.nullable(),
  triedCount: z.number().int().nonnegative(),
  gotItCount: z.number().int().nonnegative(),
  partlyCount: z.number().int().nonnegative(),
  notYetCount: z.number().int().nonnegative(),
});
export type TeacherPracticeSummary = z.infer<typeof TeacherPracticeSummary>;

/** PUT /api/lectures/[lectureId]/practice (teacher) body is PracticeQuestion → PracticePutResponse; DELETE → 204 */
export const PracticePutResponse = z.object({ practice: PracticeQuestion });
export type PracticePutResponse = z.infer<typeof PracticePutResponse>;

/** Server-rendered lecture detail for its teacher: Overview and Transcript tabs */
export const LectureOverview = z.object({
  lecture: TeacherLectureSummary,
  /** Students in the class who have played any of it */
  listenedCount: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  /** One value per started minute: asks in that minute plus STUCK_SPILL of each neighbour's (for the chart's shape) */
  stuckByMinute: z.array(z.number().nonnegative()),
  /** One whole count per started minute: questions asked about that minute, unsmoothed (for the chart's table) */
  asksByMinute: z.array(z.number().int().nonnegative()),
  /** Stored parts of the recording, and how many have a transcript */
  coverage: LectureCoverage,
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
