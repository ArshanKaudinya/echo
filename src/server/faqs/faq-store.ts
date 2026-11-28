import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Faq, UpdateFaqRequest } from "@/contracts/faqs";
import { getDb } from "@/db/client";
import { classes, faqs, lectures } from "@/db/schema";
import type { DraftQuestion, FaqDraft, FaqDraftMaterial } from "./draft-faqs";

/** The most asked questions and the segments they cite, few enough for one prompt. */
const DRAFT_QUESTION_LIMIT = 30;
const DRAFT_SEGMENT_LIMIT = 12;

export const faqColumns = {
  id: faqs.id,
  lectureId: faqs.lectureId,
  question: faqs.question,
  answer: faqs.answer,
  status: faqs.status,
  askedCount: faqs.askedCount,
  approvedAt: faqs.approvedAt,
};

type FaqRow = Pick<typeof faqs.$inferSelect, keyof typeof faqColumns>;

export function toFaq(row: FaqRow): Faq {
  return { ...row, approvedAt: row.approvedAt?.toISOString() ?? null };
}

export async function listLectureFaqs(lectureId: string): Promise<Faq[]> {
  const rows = await getDb()
    .select(faqColumns)
    .from(faqs)
    .where(eq(faqs.lectureId, lectureId))
    .orderBy(desc(faqs.askedCount), asc(faqs.createdAt), asc(faqs.id));
  return rows.map(toFaq);
}

function lecturesTaughtBy(teacherId: string) {
  return getDb()
    .select({ id: lectures.id })
    .from(lectures)
    .innerJoin(classes, eq(classes.id, lectures.classId))
    .where(eq(classes.teacherId, teacherId));
}

function ownedFaq(faqId: string, teacherId: string) {
  return and(eq(faqs.id, faqId), inArray(faqs.lectureId, lecturesTaughtBy(teacherId)));
}

/** Null when the FAQ doesn't exist or belongs to another teacher's class. */
export async function updateOwnedFaq(faqId: string, teacherId: string, changes: UpdateFaqRequest): Promise<Faq | null> {
  const [row] = await getDb()
    .update(faqs)
    .set({ question: changes.question, answer: changes.answer })
    .where(ownedFaq(faqId, teacherId))
    .returning(faqColumns);
  return row ? toFaq(row) : null;
}

/** Approving again keeps the first approval time. */
export async function approveOwnedFaq(faqId: string, teacherId: string): Promise<Faq | null> {
  const [row] = await getDb()
    .update(faqs)
    .set({ status: "approved", approvedAt: sql`coalesce(${faqs.approvedAt}, now())` })
    .where(ownedFaq(faqId, teacherId))
    .returning(faqColumns);
  return row ? toFaq(row) : null;
}

export async function deleteOwnedFaq(faqId: string, teacherId: string): Promise<boolean> {
  const deleted = await getDb().delete(faqs).where(ownedFaq(faqId, teacherId)).returning({ id: faqs.id });
  return deleted.length > 0;
}

/** Locks the lecture so two drafts at once can't both insert; approved FAQs stay. Resolves every FAQ of the lecture. */
export async function replaceDraftFaqs(lectureId: string, drafts: readonly FaqDraft[]): Promise<Faq[]> {
  await getDb().transaction(async (tx) => {
    await tx.select({ id: lectures.id }).from(lectures).where(eq(lectures.id, lectureId)).for("update");
    await tx.delete(faqs).where(and(eq(faqs.lectureId, lectureId), eq(faqs.status, "draft")));
    if (drafts.length > 0) await tx.insert(faqs).values(drafts.map((draft) => ({ lectureId, ...draft })));
  });
  return listLectureFaqs(lectureId);
}

interface DraftQuestionRow extends Record<string, unknown> {
  text: string;
  answer: string | null;
  question_count: number;
  weight: number;
}

interface SegmentTextRow extends Record<string, unknown> {
  text: string;
}

/**
 * Root questions citing the lecture, grouped by text and ranked by how many students asked or tapped "Me too" on
 * them; the segments those questions cited; and the questions of FAQs already approved.
 */
export async function loadFaqDraftMaterial(lectureId: string): Promise<FaqDraftMaterial> {
  const db = getDb();
  const [questionRows, segmentRows, approvedRows] = await Promise.all([
    db.execute<DraftQuestionRow>(sql`
      with lecture_questions as (
        select q.final_text,
               coalesce(q.teacher_answer, q.answer) as answer,
               q.teacher_answer is not null as corrected,
               q.created_at,
               1 + (
                 select count(*)::int
                 from doubt_votes v
                 inner join doubts d on d.id = v.doubt_id
                 where d.question_id = q.id
               ) as weight
        from questions q
        where q.parent_question_id is null
          and exists (
            select 1
            from question_segments qs
            inner join segments s on s.id = qs.segment_id
            where qs.question_id = q.id and s.lecture_id = ${lectureId}
          )
      )
      select (array_agg(final_text order by created_at desc))[1] as text,
             (array_agg(answer order by corrected desc, answer is null, created_at desc))[1] as answer,
             count(*)::int as question_count,
             sum(weight)::int as weight
      from lecture_questions
      group by lower(trim(final_text))
      order by weight desc, max(created_at) desc
      limit ${DRAFT_QUESTION_LIMIT}
    `),
    db.execute<SegmentTextRow>(sql`
      select s.text
      from segments s
      inner join question_segments qs on qs.segment_id = s.id
      inner join questions q on q.id = qs.question_id
      where s.lecture_id = ${lectureId} and q.parent_question_id is null and s.text <> ''
      group by s.id, s.text, s.start_ms
      order by count(*) desc, s.start_ms
      limit ${DRAFT_SEGMENT_LIMIT}
    `),
    db
      .select({ question: faqs.question })
      .from(faqs)
      .where(and(eq(faqs.lectureId, lectureId), eq(faqs.status, "approved"))),
  ]);

  return {
    questions: questionRows.rows.map(
      (row): DraftQuestion => ({
        text: row.text,
        answer: row.answer,
        questionCount: row.question_count,
        weight: row.weight,
      }),
    ),
    segmentTexts: segmentRows.rows.map((row) => row.text),
    approvedQuestions: approvedRows.map((row) => row.question),
  };
}
