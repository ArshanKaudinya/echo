"use client";

import { useId, useState, type FormEvent } from "react";
import { TextField } from "@/components/ui/text-field";
import type { ClassSummary } from "@/contracts/classes";
import { LectureTopic } from "@/contracts/lectures";
import { useMessages } from "@/i18n/i18n-provider";
import { DoneCard } from "./done-card";
import { LiveTranscript } from "./live-transcript";
import { MarkMomentButton } from "./mark-moment-button";
import { RecordCard } from "./record-card";
import { RecordHint } from "./record-hint";
import { ResendNotice } from "./resend-notice";
import { ReviewCard } from "./review-card";
import { useRecordingSession } from "./use-recording-session";

type Classroom = Pick<ClassSummary, "id" | "name">;

function lectureHref(classId: string, lectureId: string): string {
  return `/teach/${classId}/lectures/${lectureId}`;
}

export function Recorder({ classroom, classroomLabel }: { classroom: Classroom; classroomLabel: string }) {
  const { record: copy } = useMessages();
  const session = useRecordingSession(classroom.id);
  const topicErrorId = useId();
  const [topicMissing, setTopicMissing] = useState(false);
  const { state } = session;
  const canEditTopic = (state.phase === "idle" && !state.starting) || state.phase === "done";

  function startRecording(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const topic = LectureTopic.safeParse(new FormData(event.currentTarget).get("topic"));
    setTopicMissing(!topic.success);
    if (!topic.success) {
      event.currentTarget.querySelector<HTMLInputElement>("input[name=topic]")?.focus();
      return;
    }
    void session.start(topic.data);
  }

  if (!session.canRecord) {
    return (
      <p role="alert" className="rounded-record border border-line bg-surface px-5 py-7 text-center text-15 text-danger">
        {copy.browserCantRecord}
      </p>
    );
  }

  return (
    <>
      {session.resends.map((resend) => (
        <ResendNotice
          key={resend.lectureId}
          resend={resend}
          lectureHref={lectureHref(classroom.id, resend.lectureId)}
          onRetryRefused={() => session.retryResend(resend.lectureId)}
          onLeaveOutRefused={() => session.leaveOutResend(resend.lectureId)}
        />
      ))}
      <form noValidate onSubmit={startRecording} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <TextField
            label={copy.topic}
            name="topic"
            required
            maxLength={LectureTopic.maxLength ?? undefined}
            placeholder={copy.topicPlaceholder}
            readOnly={!canEditTopic}
            aria-invalid={topicMissing || undefined}
            aria-describedby={topicMissing ? topicErrorId : undefined}
            onChange={() => setTopicMissing(false)}
          />
          {topicMissing && (
            <p id={topicErrorId} role="alert" className="text-14 text-danger">
              {copy.topicMissing}
            </p>
          )}
        </div>
        <RecordCard
          phase={state.phase}
          starting={state.phase === "idle" && state.starting}
          elapsedMs={session.elapsedMs}
          onStop={() => void session.stop()}
        >
          <RecordHint
            state={state}
            quiet={session.quiet}
            unsentParts={session.deviceParts.sending}
            uploadsPaused={session.uploadsPaused}
            canFinishWithoutMissing={session.canFinishWithoutMissing}
            onFinishWithoutMissing={session.finishWithoutMissing}
            onRetryEnd={session.retryEnd}
          />
          {state.phase === "recording" && (
            <MarkMomentButton lectureId={state.recording.lecture.id} elapsedMs={session.elapsedMs} />
          )}
        </RecordCard>
      </form>
      {session.liveLines.length > 0 && (
        <LiveTranscript lines={session.liveLines} followNewest={state.phase === "recording"} />
      )}
      {state.phase === "review" && (
        <ReviewCard
          classroomLabel={classroomLabel}
          classroomName={classroom.name}
          coverage={state.coverage}
          device={session.deviceParts}
          interruption={state.interruption}
          error={state.error}
          actions={session}
        />
      )}
      {state.phase === "done" && (
        <DoneCard
          outcome={state.outcome}
          classroomName={classroom.name}
          lectureHref={lectureHref(classroom.id, state.recording.lecture.id)}
          onRecordAnother={session.reset}
        />
      )}
    </>
  );
}
