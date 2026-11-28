import Link from "next/link";
import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import type { LectureInsightsResponse } from "@/contracts/insights";
import type { Lecture } from "@/contracts/lectures";
import type { ReviewedQuestion } from "@/contracts/questions";
import type { SessionUser } from "@/contracts/session";
import { getLanguageModel } from "@/server/adapters";
import { requireSession } from "@/server/auth/session";
import { findLectureInsights } from "@/server/insights/lecture-insights";
import { findLecture } from "@/server/lectures/lectures";
import { listReviewedQuestions } from "@/server/questions/reviewed-questions";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { EmptyState } from "@/components/empty-state";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { ScreenHeader } from "@/components/screen-header";
import { WrongRoleNotice } from "@/components/wrong-role-notice";
import { AnswerCard } from "../../../answer-card";
import { DoubtChart } from "./doubt-chart";
import { DraftFaqsButton } from "./draft-faqs-button";
import { FaqCard } from "./faq-card";

type InsightsData = { lecture: Lecture; insights: LectureInsightsResponse; questions: ReviewedQuestion[] };

async function loadInsights(lectureId: string, teacher: SessionUser): Promise<InsightsData | null> {
  const lecture = await findLecture(lectureId, teacher);
  if (!lecture) return null;
  const [insights, questions] = await Promise.all([findLectureInsights(lecture.id), listReviewedQuestions(lecture.id)]);
  return { lecture, insights, questions };
}

export default async function InsightsPage({
  params,
  searchParams,
}: PageProps<"/classes/[classId]/lectures/[lectureId]/insights">) {
  const { classId, lectureId } = await params;
  if (!Id.safeParse(lectureId).success) notFound();
  const user = await requireSession();
  if (user.role !== "teacher") return <WrongRoleNotice intendedRole="teacher" backHref={`/classes/${classId}`} />;

  let loaded: InsightsData | null;
  try {
    loaded = await loadInsights(lectureId, user);
  } catch (error) {
    console.error("[insights] could not load lecture insights", error);
    return <DatabaseUnavailableNotice />;
  }
  if (!loaded || loaded.lecture.classId !== classId) notFound();
  const { lecture, insights, questions } = loaded;

  const bucketMs = insights.bucketMinutes * 60_000;
  const stretch = Number((await searchParams).stretch);
  const selectedIndex = Number.isInteger(stretch) && stretch >= 0 && stretch < insights.buckets.length ? stretch : null;
  const stretchOf = (question: ReviewedQuestion) => {
    const cited = question.references.find((reference) => reference.lectureId === lecture.id);
    return cited ? Math.floor(cited.startMs / bucketMs) : null;
  };
  const shownQuestions = selectedIndex === null ? questions : questions.filter((question) => stretchOf(question) === selectedIndex);
  const pageHref = `/classes/${classId}/lectures/${lecture.id}/insights`;
  const canDraft = getLanguageModel().isConfigured();

  return (
    <>
      <Link href={`/classes/${classId}/lectures/${lecture.id}`} className="block truncate text-sm font-medium text-accent-deep">
        ← {lecture.topic}
      </Link>
      <ScreenHeader title="Insights" subtitle="Where students got stuck in this lecture. A mirror for you, not a score." />

      <section aria-labelledby="doubts-per-stretch" className="space-y-3">
        <h2 id="doubts-per-stretch" className="font-serif text-xl font-semibold">
          Doubts per {insights.bucketMinutes}-minute stretch
        </h2>
        <DoubtChart
          buckets={insights.buckets}
          bucketMinutes={insights.bucketMinutes}
          selectedIndex={selectedIndex}
          pageHref={pageHref}
        />
      </section>

      <section aria-labelledby="faqs" className="space-y-3">
        <h2 id="faqs" className="font-serif text-xl font-semibold">
          FAQs
        </h2>
        {!canDraft && (
          <KeyNotSetNotice title="Language-model key not set">
            Echo can&apos;t draft FAQs until the server has a language-model key.
          </KeyNotSetNotice>
        )}
        {insights.faqs.length === 0 ? (
          <EmptyState>
            Echo drafts FAQs from this lecture&apos;s top doubts. Approve one to pin it to the Doubt Wall, or Edit it
            first.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {insights.faqs.map((faq) => (
              <li key={faq.id}>
                <FaqCard faq={faq} />
              </li>
            ))}
          </ul>
        )}
        <DraftFaqsButton lectureId={lecture.id} isRedraft={insights.faqs.length > 0} disabled={!canDraft} />
      </section>

      <section id="answers" aria-labelledby="echo-answers" className="scroll-mt-4 space-y-3">
        <h2 id="echo-answers" className="font-serif text-xl font-semibold">
          Echo&apos;s answers
        </h2>
        {selectedIndex !== null && (
          <p className="flex items-center justify-between gap-3 rounded-xl bg-accent-soft px-4 py-2 text-sm">
            <span>
              From minute {selectedIndex * insights.bucketMinutes} to {(selectedIndex + 1) * insights.bucketMinutes}
            </span>
            <Link href={`${pageHref}#answers`} replace className="min-h-11 content-center font-medium text-accent-deep">
              Show all
            </Link>
          </p>
        )}
        {shownQuestions.length === 0 ? (
          <EmptyState>Answers Echo gave students appear here. Use Edit answer to correct one.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {shownQuestions.map((question) => (
              <li key={question.id}>
                <AnswerCard question={question} lectureId={lecture.id} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
