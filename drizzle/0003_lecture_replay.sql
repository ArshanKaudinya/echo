CREATE TYPE "public"."answer_language" AS ENUM('en', 'hinglish', 'hi');--> statement-breakpoint
CREATE TYPE "public"."app_language" AS ENUM('en', 'hi');--> statement-breakpoint
CREATE TYPE "public"."question_status" AS ENUM('answered', 'resolved', 'unclear');--> statement-breakpoint
CREATE TYPE "public"."text_size" AS ENUM('S', 'M', 'L');--> statement-breakpoint
CREATE TABLE "lecture_progress" (
	"user_id" uuid NOT NULL,
	"lecture_id" uuid NOT NULL,
	"position_ms" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lecture_progress_user_id_lecture_id_pk" PRIMARY KEY("user_id","lecture_id"),
	CONSTRAINT "lecture_progress_position" CHECK ("lecture_progress"."position_ms" >= 0)
);
--> statement-breakpoint
CREATE TABLE "transcript_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lecture_id" uuid NOT NULL,
	"segment_id" uuid NOT NULL,
	"start_ms" integer NOT NULL,
	"end_ms" integer NOT NULL,
	"text" text NOT NULL,
	CONSTRAINT "transcript_lines_time_range" CHECK ("transcript_lines"."start_ms" >= 0 AND "transcript_lines"."end_ms" >= "transcript_lines"."start_ms")
);
--> statement-breakpoint
ALTER TABLE "classes" ADD COLUMN "subject" text;--> statement-breakpoint
ALTER TABLE "doubts" ADD COLUMN "lecture_id" uuid;--> statement-breakpoint
ALTER TABLE "doubts" ADD COLUMN "cited_line_id" uuid;--> statement-breakpoint
ALTER TABLE "doubts" ADD COLUMN "cleared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "lecture_id" uuid;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "context_line_id" uuid;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "cited_line_id" uuid;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "status" "question_status" DEFAULT 'answered' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "app_language" "app_language" DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "answer_language" "answer_language" DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "text_size" text_size DEFAULT 'M' NOT NULL;--> statement-breakpoint
ALTER TABLE "lecture_progress" ADD CONSTRAINT "lecture_progress_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lecture_progress" ADD CONSTRAINT "lecture_progress_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript_lines" ADD CONSTRAINT "transcript_lines_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transcript_lines" ADD CONSTRAINT "transcript_lines_segment_id_segments_id_fk" FOREIGN KEY ("segment_id") REFERENCES "public"."segments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lecture_progress_lecture_idx" ON "lecture_progress" USING btree ("lecture_id");--> statement-breakpoint
CREATE INDEX "transcript_lines_lecture_start_idx" ON "transcript_lines" USING btree ("lecture_id","start_ms");--> statement-breakpoint
CREATE INDEX "transcript_lines_segment_idx" ON "transcript_lines" USING btree ("segment_id");--> statement-breakpoint
ALTER TABLE "doubts" ADD CONSTRAINT "doubts_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doubts" ADD CONSTRAINT "doubts_cited_line_id_transcript_lines_id_fk" FOREIGN KEY ("cited_line_id") REFERENCES "public"."transcript_lines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_lecture_id_lectures_id_fk" FOREIGN KEY ("lecture_id") REFERENCES "public"."lectures"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_context_line_id_transcript_lines_id_fk" FOREIGN KEY ("context_line_id") REFERENCES "public"."transcript_lines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_cited_line_id_transcript_lines_id_fk" FOREIGN KEY ("cited_line_id") REFERENCES "public"."transcript_lines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "doubts_lecture_idx" ON "doubts" USING btree ("lecture_id");--> statement-breakpoint
CREATE INDEX "questions_lecture_idx" ON "questions" USING btree ("lecture_id");--> statement-breakpoint
CREATE INDEX "questions_student_created_idx" ON "questions" USING btree ("student_id","created_at");--> statement-breakpoint
INSERT INTO "transcript_lines" ("lecture_id", "segment_id", "start_ms", "end_ms", "text")
SELECT "lecture_id", "id", "start_ms", "end_ms", "text" FROM "segments" WHERE "text" <> '';--> statement-breakpoint
UPDATE "questions" q SET "lecture_id" = coalesce(
  (SELECT s."lecture_id" FROM "question_segments" qs JOIN "segments" s ON s."id" = qs."segment_id"
   WHERE qs."question_id" = coalesce(q."parent_question_id", q."id") ORDER BY qs."rank" LIMIT 1),
  (SELECT l."id" FROM "lectures" l WHERE l."class_id" = q."class_id" AND l."status" = 'published'
   ORDER BY l."started_at" DESC LIMIT 1)
);--> statement-breakpoint
UPDATE "doubts" d SET "lecture_id" = coalesce(
  (SELECT q."lecture_id" FROM "questions" q WHERE q."id" = d."question_id"),
  (SELECT l."id" FROM "lectures" l WHERE l."class_id" = d."class_id" AND l."status" = 'published'
   ORDER BY l."started_at" DESC LIMIT 1)
);--> statement-breakpoint
DELETE FROM "doubts" WHERE "lecture_id" IS NULL;--> statement-breakpoint
ALTER TABLE "doubts" ALTER COLUMN "lecture_id" SET NOT NULL;--> statement-breakpoint
UPDATE "questions" SET "status" = 'unclear' WHERE "id" IN (SELECT "question_id" FROM "doubts" WHERE "question_id" IS NOT NULL);
