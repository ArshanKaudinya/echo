import { useId, useState, type FormEvent } from "react";
import { QuestionText } from "@/contracts/questions";
import type { MyQuestion } from "@/contracts/student";
import { formatClock } from "@/app/_shared/format";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/section-label";
import { Sheet } from "@/components/ui/sheet";
import { TextField } from "@/components/ui/text-field";
import { useMessages } from "@/i18n/i18n-provider";
import { useShareQuestion } from "./use-share-question";

type ShareDoubtSheetProps = {
  /** Open while a question is given. */
  question: MyQuestion | null;
  teacherName: string;
  onClose: () => void;
  onShared: (question: MyQuestion) => void;
  closeDoubtSheet: (() => void) | undefined;
};

/** Rendered beside the doubt sheet, never inside it, so Escape or Back closes only this sheet. */
export function ShareDoubtSheet({ question, ...formProps }: ShareDoubtSheetProps) {
  const { doubts } = useMessages();
  const titleId = useId();

  return (
    <Sheet
      open={question !== null}
      onOpenChange={(open) => !open && formProps.onClose()}
      labelledBy={titleId}
      maxHeight="80vh"
      closeLabel={doubts.close}
    >
      {question && <ShareDoubtForm key={question.id} question={question} titleId={titleId} {...formProps} />}
    </Sheet>
  );
}

type ShareDoubtFormProps = Omit<ShareDoubtSheetProps, "question"> & { question: MyQuestion; titleId: string };

function ShareDoubtForm({ question, titleId, teacherName, onClose, onShared, closeDoubtSheet }: ShareDoubtFormProps) {
  const { doubts } = useMessages();
  const noteId = useId();
  const previewId = useId();
  const [wording, setWording] = useState(question.text);
  const { pending, failed, share } = useShareQuestion({
    teacherName,
    onShared,
    closeSheets: () => {
      onClose();
      closeDoubtSheet?.();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("text") ?? "").trim();
    if (text) share(question.id, text);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 px-5 pt-1.5 pb-6">
      <h2 id={titleId} className="pr-10 font-serif text-20 font-semibold">
        {doubts.shareTitle}
      </h2>
      <TextField
        name="text"
        label={doubts.shareField}
        defaultValue={question.text}
        onChange={(event) => setWording(event.target.value)}
        required
        maxLength={QuestionText.maxLength ?? undefined}
        aria-describedby={noteId}
      />
      <p id={noteId} className="text-14 leading-5 text-ink-soft">
        {doubts.shareWhoSees}
      </p>
      <section aria-labelledby={previewId} className="flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
        <SectionLabel level={3} id={previewId}>
          {doubts.sharePreview}
        </SectionLabel>
        <p className="text-16 leading-5.75 font-semibold break-words">{wording.trim()}</p>
        {question.citedLine && (
          <figure className="flex flex-col gap-1 rounded-control border border-paper-edge bg-paper px-3 py-2.5">
            <figcaption className="font-mono text-11 text-ink-faint">{formatClock(question.citedLine.startMs)}</figcaption>
            <blockquote className="text-14 leading-5.5 text-transcript-ink">{question.citedLine.text}</blockquote>
          </figure>
        )}
        <p className="text-13 leading-4.5 text-ink-soft">{doubts.shareAnswerPrivate}</p>
      </section>
      {failed && (
        <p role="alert" className="text-14 text-danger">
          {doubts.shareFailed}
        </p>
      )}
      <Button type="submit" variant="primary" size={52} pending={pending}>
        {doubts.shareSubmit}
      </Button>
    </form>
  );
}
