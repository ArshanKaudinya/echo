import { useId, type FormEvent } from "react";
import { QuestionText } from "@/contracts/questions";
import type { MyQuestion } from "@/contracts/student";
import { Button } from "@/components/ui/button";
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
        required
        maxLength={QuestionText.maxLength ?? undefined}
        aria-describedby={noteId}
      />
      <p id={noteId} className="text-14 leading-5 text-ink-soft">
        {doubts.shareWhoSees}
      </p>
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
