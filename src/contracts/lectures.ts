import { z } from "zod";
import { LECTURE_STATUSES } from "./enums";
import { Id, IsoDateTime } from "./common";
import { Segment } from "./segments";
import { LectureCoverage } from "./teacher";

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

/**
 * POST /api/lectures/[lectureId]/end (teacher) → LectureResponse, status becomes "draft".
 * `recordedParts` seals the recording: how many parts the recorder made, including any that came out empty, so every
 * device can tell which are missing. A client from before the seal sends no body; 0 then lets the server count the parts
 * it holds.
 */
export const EndLectureRequest = z.object({
  recordedParts: z.number().int().nonnegative().max(2000).default(0),
});
export type EndLectureRequest = z.infer<typeof EndLectureRequest>;

/** What POST /end answers: the sealed lecture and the server's coverage of it. */
export const EndLectureResponse = LectureResponse.extend({
  coverage: LectureCoverage,
});
export type EndLectureResponse = z.infer<typeof EndLectureResponse>;

/**
 * POST /api/lectures/[lectureId]/publish (teacher) → LectureResponse, embeds segments, status becomes "published".
 * A lecture with missing or uncaptioned parts is refused (409) unless `acceptGaps` says the teacher confirmed them;
 * left out, it is false.
 */
export const PublishLectureRequest = z.object({
  acceptGaps: z.boolean().default(false),
});
export type PublishLectureRequest = z.infer<typeof PublishLectureRequest>;

/** PATCH /api/lectures/[lectureId] (teacher) → LectureResponse; renames the lecture in any status */
export const UpdateLectureRequest = z.object({ topic: LectureTopic });
export type UpdateLectureRequest = z.infer<typeof UpdateLectureRequest>;

/** POST /api/lectures/[lectureId]/unpublish (teacher) → LectureResponse, status goes back to "draft" and students stop seeing it */
