CREATE TYPE "public"."abstain_reason" AS ENUM('no_match', 'captions_incomplete');--> statement-breakpoint
CREATE TABLE "key_moments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecture_id" uuid NOT NULL,
	"at_ms" integer NOT NULL,
	"title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "key_moments_at" CHECK ("key_moments"."at_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "storage_deletions" (
	"path" text PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "practice_attempts_lecture_student_unique";--> statement-breakpoint
ALTER TABLE "doubts" ADD COLUMN "teacher_reply" text;--> statement-breakpoint
ALTER TABLE "doubts" ADD COLUMN "teacher_replied_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lecture_progress" ADD COLUMN "listened_ms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lectures" ADD COLUMN "recorded_parts" integer;--> statement-breakpoint
ALTER TABLE "practice_attempts" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "practice_attempts" ALTER COLUMN "revision" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "practice_questions" ADD COLUMN "revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "abstain_reason" "abstain_reason";--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "parent_question_id" uuid;--> statement-breakpoint
ALTER TABLE "key_moments" ADD CONSTRAINT "key_moments_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "key_moments_lecture_idx" ON "key_moments" USING btree ("lecture_id","at_ms");--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_parent_question_id_questions_id_fk" FOREIGN KEY ("parent_question_id") REFERENCES "public"."questions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "practice_attempts_lecture_student_revision_unique" ON "practice_attempts" USING btree ("lecture_id","student_id","revision");--> statement-breakpoint
ALTER TABLE "doubts" ADD CONSTRAINT "doubts_teacher_reply_dated" CHECK (("doubts"."teacher_reply" IS NULL) = ("doubts"."teacher_replied_at" IS NULL));--> statement-breakpoint
ALTER TABLE "lecture_progress" ADD CONSTRAINT "lecture_progress_listened" CHECK ("lecture_progress"."listened_ms" >= 0);--> statement-breakpoint
ALTER TABLE "lectures" ADD CONSTRAINT "lectures_recorded_parts" CHECK ("lectures"."recorded_parts" >= 0);--> statement-breakpoint
ALTER TABLE "practice_questions" ADD CONSTRAINT "practice_questions_revision" CHECK ("practice_questions"."revision" >= 1);--> statement-breakpoint
UPDATE "lecture_progress" SET "listened_ms" = "position_ms";--> statement-breakpoint
UPDATE "questions" SET "abstain_reason" = 'no_match' WHERE "lecture_id" IS NOT NULL AND "cited_line_id" IS NULL;
