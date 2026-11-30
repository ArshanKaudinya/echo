import { z } from "zod";
import { LECTURE_STATUSES, PRACTICE_CHANGES } from "./enums";
import { Id, IsoDateTime } from "./common";
import { TeacherReply } from "./doubts";
import { AudioChunk, LineAskCount, LineRef, TranscriptLine } from "./lines";
import { KeyMoment } from "./moments";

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
  teacherReply: TeacherReply.nullable(),
});
export type OpenClassDoubt = z.infer<typeof OpenClassDoubt>;

export const TeacherClassDoubt = z.object({
  id: Id,
  text: z.string(),
  /** The line the student asked from, else the line Echo answered from */
  line: LineRef.nullable(),
  voteCount: z.number().int().nonnegative(),
  /** Discussed in class */
  cleared: z.boolean(),
  /** Replied in Echo */
  teacherReply: TeacherReply.nullable(),
  createdAt: IsoDateTime,
});
export type TeacherClassDoubt = z.infer<typeof TeacherClassDoubt>;

export const TeacherLine = TranscriptLine.extend({ askCount: LineAskCount });
export type TeacherLine = z.infer<typeof TeacherLine>;

/**
 * What the server holds of a recording. `expectedParts` is what the recorder reported when the class ended (null while
 * recording, and for lectures recorded before Echo kept it); positions below it with no stored part are missing.
 * Every received part is exactly one of captioned, silent (transcribed, no speech) or failed (no transcript).
 */
export const LectureCoverage = z.object({
  expectedParts: z.number().int().nonnegative().nullable(),
  receivedParts: z.number().int().nonnegative(),
  captionedParts: z.number().int().nonnegative(),
  silentParts: z.number().int().nonnegative(),
  failedParts: z.number().int().nonnegative(),
  missingPositions: z.array(z.number().int().nonnegative()),
});
export type LectureCoverage = z.infer<typeof LectureCoverage>;

/** Parts students won't get, or won't get captions for. A part with no speech is complete, so it is never a gap. */
export function hasRecordingGaps(coverage: LectureCoverage): boolean {
  return coverage.missingPositions.length > 0 || coverage.failedParts > 0;
}

/** POST /api/lectures/[lectureId]/retranscribe (teacher, unpublished lecture): transcribes failed parts again from their stored audio */
export const RetranscribeResponse = z.object({ coverage: LectureCoverage });
export type RetranscribeResponse = z.infer<typeof RetranscribeResponse>;

/** The teacher's "try a new example" question for a lecture */
export const PracticeQuestion = z.object({
  question: z.string().trim().min(1).max(1000),
  answer: z.string().trim().min(1).max(2000),
});
export type PracticeQuestion = z.infer<typeof PracticeQuestion>;

/** Counts only, never who; the counts are tries at the current revision */
export const TeacherPracticeSummary = z.object({
  practice: PracticeQuestion.nullable(),
  revision: z.number().int().positive().nullable(),
  triedCount: z.number().int().nonnegative(),
  gotItCount: z.number().int().nonnegative(),
  partlyCount: z.number().int().nonnegative(),
  notYetCount: z.number().int().nonnegative(),
});
export type TeacherPracticeSummary = z.infer<typeof TeacherPracticeSummary>;

/**
 * PUT /api/lectures/[lectureId]/practice (teacher) → PracticePutResponse; DELETE → 204 (removes it with every try).
 * `change` matters only when a question exists: "wording" keeps the revision and its tries, "new_question" starts a
 * new revision that students must try before they see its answer.
 */
export const PracticePutRequest = PracticeQuestion.extend({
  change: z.enum(PRACTICE_CHANGES),
});
export type PracticePutRequest = z.infer<typeof PracticePutRequest>;

export const PracticePutResponse = z.object({
  practice: PracticeQuestion,
  revision: z.number().int().positive(),
});
export type PracticePutResponse = z.infer<typeof PracticePutResponse>;

/** Server-rendered lecture detail for its teacher: Overview and Transcript tabs */
export const LectureOverview = z.object({
  lecture: TeacherLectureSummary,
  /** Students in the class who have actually played some of it */
  startedReplayCount: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  /** One whole count per started minute: questions asked about that minute */
  asksByMinute: z.array(z.number().int().nonnegative()),
  /** Stored parts of the recording, and how many have a transcript */
  coverage: LectureCoverage,
  lines: z.array(TeacherLine),
  /** The lecture's audio, so the teacher can listen to any line */
  audio: z.array(AudioChunk),
  /** Every moment the teacher marked, titled or not, in lecture order */
  keyMoments: z.array(KeyMoment),
  /** Up to STUCK_TOP_MOMENTS lines, most asked first; lines nobody asked about are left out */
  topMoments: z.array(TeacherLine),
  /** Not yet taken up first, then most votes */
  classDoubts: z.array(TeacherClassDoubt),
});
export type LectureOverview = z.infer<typeof LectureOverview>;

/** PUT (take up) and DELETE (undo) /api/doubts/[doubtId]/cleared (teacher of the class) */
export const TeacherClassDoubtResponse = z.object({ doubt: TeacherClassDoubt });
export type TeacherClassDoubtResponse = z.infer<
  typeof TeacherClassDoubtResponse
>;

/** DELETE /api/lectures/[lectureId] (teacher) → 204; discards a lecture that is not published, with its audio. */
