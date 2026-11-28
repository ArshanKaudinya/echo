CREATE TYPE "public"."follow_up_kind" AS ENUM('simpler', 'example', 'deeper');--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
DROP INDEX "glossary_terms_class_term_unique";--> statement-breakpoint
ALTER TABLE "faqs" ADD COLUMN "asked_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "glossary_terms" ADD COLUMN "lecture_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "lectures" ADD COLUMN "glossary_built_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "follow_up_kind" "follow_up_kind";--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "embedding" vector(1536);--> statement-breakpoint
ALTER TABLE "glossary_terms" ADD CONSTRAINT "glossary_terms_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "glossary_terms_class_lower_term_unique" ON "glossary_terms" USING btree ("class_id",lower("term"));--> statement-breakpoint
CREATE INDEX "glossary_terms_lecture_idx" ON "glossary_terms" USING btree ("lecture_id");--> statement-breakpoint
CREATE INDEX "questions_class_teacher_answer_idx" ON "questions" USING btree ("class_id") WHERE "questions"."teacher_answer" is not null;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_teacher_correction_pair" CHECK (("questions"."teacher_answer" is null) = ("questions"."teacher_corrected_at" is null));--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_follow_up_has_parent" CHECK ("questions"."follow_up_kind" is null or "questions"."parent_question_id" is not null);