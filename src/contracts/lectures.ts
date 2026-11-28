import { z } from "zod";
import { LECTURE_STATUSES } from "./enums";
import { Id, IsoDateTime } from "./common";
import { Segment } from "./segments";

export const LectureTopic = z.string().trim().min(1).max(120);

export const Lecture = z.object({
  id: Id,
  classId: Id,
  topic: LectureTopic,
  status: z.enum(LECTURE_STATUSES),
  startedAt: IsoDateTime,
  endedAt: IsoDateTime.nullable(),
  publishedAt: IsoDateTime.nullable(),
  /** When Echo last learned this lecture's terms; null until the glossary has been built. */
  glossaryBuiltAt: IsoDateTime.nullable(),
  segmentCount: z.number().int().nonnegative(),
});
export type Lecture = z.infer<typeof Lecture>;

/** POST /api/classes/[classId]/lectures (teacher) — "Start class" */
export const StartLectureRequest = z.object({ topic: LectureTopic });
export type StartLectureRequest = z.infer<typeof StartLectureRequest>;

export const LectureResponse = z.object({ lecture: Lecture });
export type LectureResponse = z.infer<typeof LectureResponse>;

/** GET /api/lectures/[lectureId] — students receive published lectures only */
export const GetLectureResponse = z.object({
  lecture: Lecture,
  segments: z.array(Segment),
});
export type GetLectureResponse = z.infer<typeof GetLectureResponse>;

/** POST /api/lectures/[lectureId]/end (teacher) → LectureResponse, status becomes "draft" */
/** POST /api/lectures/[lectureId]/publish (teacher) → LectureResponse, embeds segments, status becomes "published" */

/** PATCH /api/lectures/[lectureId] (teacher) → LectureResponse; renames the lecture in any status */
export const UpdateLectureRequest = z.object({ topic: LectureTopic });
export type UpdateLectureRequest = z.infer<typeof UpdateLectureRequest>;

/** POST /api/lectures/[lectureId]/unpublish (teacher) → LectureResponse, status goes back to "draft" and students stop seeing it */
