ALTER TABLE "questions" ADD COLUMN "request_id" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "questions_student_request_unique" ON "questions" USING btree ("student_id","request_id");