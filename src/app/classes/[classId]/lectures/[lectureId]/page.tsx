import Link from "next/link";
import { notFound } from "next/navigation";
import { Id } from "@/contracts/common";
import type { GlossaryTerm } from "@/contracts/glossary";
import type { Lecture } from "@/contracts/lectures";
import type { Segment } from "@/contracts/segments";
import { getEmbeddings, getLanguageModel } from "@/server/adapters";
import { requireSession } from "@/server/auth/session";
import { listLectureTerms } from "@/server/glossary/glossary-store";
import { findLecture, listSegments } from "@/server/lectures/lectures";
import { segmentsWithText } from "@/server/lectures/publish-lecture";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { EmptyState } from "@/components/empty-state";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { ScreenHeader } from "@/components/screen-header";
import { card, secondaryButton } from "@/components/styles";
import { WrongRoleNotice } from "@/components/wrong-role-notice";
import { formatClock, formatDate } from "@/app/_shared/format";
import { BuildGlossaryButton, DeleteSegmentButton, EndLectureButton, PublishLectureButton } from "./lecture-actions";

export default async function LectureReviewPage({ params }: PageProps<"/classes/[classId]/lectures/[lectureId]">) {
  const { classId, lectureId } = await params;
  if (!Id.safeParse(lectureId).success) notFound();
  const user = await requireSession();
  if (user.role !== "teacher") return <WrongRoleNotice intendedRole="teacher" backHref={`/classes/${classId}`} />;

  let loaded: { lecture: Lecture; segments: Segment[]; terms: GlossaryTerm[] } | null = null;
  try {
    const lecture = await findLecture(lectureId, user);
    if (lecture) {
      const [segments, terms] = await Promise.all([listSegments(lecture.id), listLectureTerms(lecture.id)]);
      loaded = { lecture, segments, terms };
    }
  } catch (error) {
    console.error("[lectures] could not load lecture for review", error);
    return <DatabaseUnavailableNotice />;
  }
  if (!loaded || loaded.lecture.classId !== classId) notFound();
  const { lecture, segments, terms } = loaded;

  return (
    <>
      <ScreenHeader title={lecture.topic} subtitle={describeStatus(lecture)} />
      <LectureStatusPanel lecture={lecture} segments={segments} />
      {lecture.status === "published" && <GlossaryPanel lecture={lecture} terms={terms} />}

      <section className="space-y-3">
        <h2 className="font-serif text-xl font-semibold">Recording</h2>
        {segments.length === 0 ? (
          <EmptyState>No recorded parts in this lecture.</EmptyState>
        ) : (
          <ol className="space-y-3">
            {segments.map((segment) => (
              <li key={segment.id} className={`${card} space-y-3`}>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-sm font-semibold tabular-nums">{formatClock(segment.startMs)}</span>
                  <DeleteSegmentButton segmentId={segment.id} />
                </div>
                <SegmentText segment={segment} />
                <audio controls preload="none" src={segment.audioUrl} className="w-full" />
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}

function describeStatus(lecture: Lecture): string {
  switch (lecture.status) {
    case "recording":
      return "Still recording";
    case "draft":
      return "Draft: review it, then publish so Echo can answer from it.";
    case "published":
      return lecture.publishedAt ? `Published ${formatDate(lecture.publishedAt)}` : "Published";
  }
}

function LectureStatusPanel({ lecture, segments }: { lecture: Lecture; segments: Segment[] }) {
  switch (lecture.status) {
    case "recording":
      return (
        <div className={`${card} space-y-3`}>
          <p>This class is still marked as recording, perhaps because the recording screen was closed. End it to review and publish.</p>
          <EndLectureButton lectureId={lecture.id} />
        </div>
      );
    case "draft":
      return (
        <div className="space-y-3">
          {!getEmbeddings().isConfigured() && (
            <KeyNotSetNotice title="Embeddings key not set">
              Publishing needs an embeddings key on the server. Until it is set, this lecture stays a draft.
            </KeyNotSetNotice>
          )}
          {segmentsWithText(segments).length === 0 && (
            <p role="status" className="rounded-xl bg-accent-soft px-4 py-3">
              None of these recordings has any text, so Echo can&apos;t answer questions from this lecture. You can still
              publish it.
            </p>
          )}
          <PublishLectureButton lectureId={lecture.id} />
        </div>
      );
    case "published":
      return (
        <div className={`${card} space-y-3`}>
          <p>Students can now ask Echo about this lecture.</p>
          <Link href={`/classes/${lecture.classId}/lectures/${lecture.id}/insights`} className={`${secondaryButton} w-full`}>
            Insights
          </Link>
        </div>
      );
  }
}

function GlossaryPanel({ lecture, terms }: { lecture: Lecture; terms: GlossaryTerm[] }) {
  return (
    <section aria-labelledby="glossary-heading" className="space-y-3">
      <h2 id="glossary-heading" className="font-serif text-xl font-semibold">
        Terms Echo listens for
      </h2>
      {lecture.glossaryBuiltAt === null ? (
        getLanguageModel().isConfigured() ? (
          <div className={`${card} space-y-3`}>
            <p>Echo hasn&apos;t learned this lecture&apos;s terms yet.</p>
            <BuildGlossaryButton lectureId={lecture.id} />
          </div>
        ) : (
          <KeyNotSetNotice title="Language-model key not set">
            Echo can&apos;t learn this lecture&apos;s terms until the server has a language-model key.
          </KeyNotSetNotice>
        )
      ) : terms.length === 0 ? (
        <EmptyState>No special terms found.</EmptyState>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {terms.map((term) => (
            <li key={term.id} className="rounded-full border border-line bg-paper-raised px-3 py-1 text-sm">
              {term.term}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SegmentText({ segment }: { segment: Segment }) {
  switch (segment.transcription) {
    case "transcribed":
      return segment.text ? <p>{segment.text}</p> : <p className="text-ink-soft">No speech heard.</p>;
    case "key_not_set":
      return <p className="text-danger">Transcription key not set</p>;
    case "failed":
      return <p className="text-danger">Transcription failed</p>;
  }
}
