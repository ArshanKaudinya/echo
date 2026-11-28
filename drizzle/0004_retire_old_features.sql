UPDATE "questions" q SET "cited_line_id" = (
  SELECT tl."id" FROM "question_segments" qs JOIN "transcript_lines" tl ON tl."segment_id" = qs."segment_id"
  WHERE qs."question_id" = q."id" AND qs."rank" = 1 AND tl."lecture_id" = q."lecture_id"
  ORDER BY tl."start_ms", tl."id" LIMIT 1
)
WHERE q."cited_line_id" IS NULL;--> statement-breakpoint
ALTER TABLE "faqs" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "question_segments" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "faqs" CASCADE;--> statement-breakpoint
DROP TABLE "question_segments" CASCADE;--> statement-breakpoint
ALTER TABLE "questions" DROP CONSTRAINT "questions_teacher_correction_pair";--> statement-breakpoint
ALTER TABLE "questions" DROP CONSTRAINT "questions_follow_up_has_parent";--> statement-breakpoint
ALTER TABLE "questions" DROP CONSTRAINT "questions_parent_question_id_questions_id_fk";
--> statement-breakpoint
DROP INDEX "questions_parent_idx";--> statement-breakpoint
DROP INDEX "questions_class_teacher_answer_idx";--> statement-breakpoint
ALTER TABLE "questions" DROP COLUMN "parent_question_id";--> statement-breakpoint
ALTER TABLE "questions" DROP COLUMN "follow_up_kind";--> statement-breakpoint
ALTER TABLE "questions" DROP COLUMN "teacher_answer";--> statement-breakpoint
ALTER TABLE "questions" DROP COLUMN "teacher_corrected_at";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "home_language";--> statement-breakpoint
DROP TYPE "public"."faq_status";--> statement-breakpoint
DROP TYPE "public"."follow_up_kind";--> statement-breakpoint
DROP TYPE "public"."home_language";