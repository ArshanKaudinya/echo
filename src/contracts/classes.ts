import { z } from "zod";
import { CLASS_CODE_PATTERN } from "./enums";
import { Id } from "./common";

export const ClassName = z.string().trim().min(1).max(80);
export const ClassSubject = z.string().trim().min(1).max(40);
export const ClassCode = z
  .string()
  .trim()
  .transform((code) => code.toUpperCase())
  .pipe(z.string().regex(CLASS_CODE_PATTERN));

export const ClassSummary = z.object({
  id: Id,
  name: ClassName,
  subject: ClassSubject.nullable(),
  code: z.string().regex(CLASS_CODE_PATTERN),
  teacherName: z.string(),
});
export type ClassSummary = z.infer<typeof ClassSummary>;

/** GET /api/classes — classes the signed-in user teaches or has joined */
export const ListClassesResponse = z.object({ classes: z.array(ClassSummary) });
export type ListClassesResponse = z.infer<typeof ListClassesResponse>;

/** POST /api/classes (teacher) */
export const CreateClassRequest = z.object({
  name: ClassName,
  subject: ClassSubject.nullable().default(null),
});
export type CreateClassRequest = z.infer<typeof CreateClassRequest>;

export const CreateClassResponse = z.object({ class: ClassSummary });
export type CreateClassResponse = z.infer<typeof CreateClassResponse>;

/** POST /api/classes/join (student). Unknown code → 404 not_found. */
export const JoinClassRequest = z.object({ code: ClassCode });
export type JoinClassRequest = z.infer<typeof JoinClassRequest>;

export const JoinClassResponse = z.object({
  class: ClassSummary,
  alreadyMember: z.boolean(),
});
export type JoinClassResponse = z.infer<typeof JoinClassResponse>;

/** PATCH /api/classes/[classId] (the class's teacher) → UpdateClassResponse */
export const UpdateClassRequest = z.object({
  name: ClassName,
  subject: ClassSubject.nullable(),
});
export type UpdateClassRequest = z.infer<typeof UpdateClassRequest>;

export const UpdateClassResponse = z.object({ class: ClassSummary });
export type UpdateClassResponse = z.infer<typeof UpdateClassResponse>;

/** DELETE /api/classes/[classId]/membership (student) → 204; the student leaves the class. Their doubts stay, anonymous. */

/** POST /api/classes/[classId]/code (the class's teacher) → UpdateClassResponse with a new code; the old one stops working */
