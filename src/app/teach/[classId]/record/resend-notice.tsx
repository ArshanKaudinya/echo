import Link from "next/link";
import { useMessages } from "@/i18n/i18n-provider";
import { isSettled } from "./upload-queue";
import type { Resend } from "./use-resends";

export function ResendNotice({ resend, lectureHref }: { resend: Resend; lectureHref: string }) {
  const { record: copy } = useMessages();
  const done = resend.uploads.length === resend.total && resend.uploads.every((upload) => isSettled(upload.state));
  const refusals = resend.uploads.flatMap((upload) => (upload.state.kind === "rejected" ? [upload.state.message] : []));
  const sent = resend.total - refusals.length;

  return (
    <div role="status" className="flex flex-col items-start gap-1 rounded-control border border-line bg-surface px-4 py-3 text-15">
      <p>
        {!done
          ? copy.resendSending(resend.total, resend.topic)
          : refusals.length === 0
            ? copy.resendSent(sent, resend.topic)
            : copy.resendPartlySent(sent, resend.total, resend.topic, refusals[0]!)}
      </p>
      {done && (
        <Link href={lectureHref} className="inline-flex min-h-tap items-center font-semibold">
          {copy.resendOpen(resend.topic)}
        </Link>
      )}
    </div>
  );
}
