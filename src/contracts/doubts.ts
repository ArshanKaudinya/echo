import { z } from "zod";
import { IsoDateTime } from "./common";

export const TeacherReplyText = z.string().trim().min(1).max(600);

/** The class teacher's written reply to a class doubt; every student who can see the doubt sees it. */
export const TeacherReply = z.object({
  text: z.string(),
  repliedAt: IsoDateTime,
});
export type TeacherReply = z.infer<typeof TeacherReply>;

/**
 * PUT /api/doubts/[doubtId]/reply (teacher of the class) → TeacherClassDoubtResponse; replaces any earlier reply.
 * DELETE removes the reply → TeacherClassDoubtResponse.
 */
export const TeacherReplyRequest = z.object({ text: TeacherReplyText });
export type TeacherReplyRequest = z.infer<typeof TeacherReplyRequest>;

/**
 * DELETE /api/doubts/[doubtId] → 204. Its author removes it from the class, or the class teacher hides it.
 * Either way the doubt and its votes are gone and the author's question is private again.
 */
