import { getSpeechToText } from "@/server/adapters";
import { requireSession } from "@/server/auth/session";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { ScreenHeader } from "@/components/screen-header";
import { WrongRoleNotice } from "@/components/wrong-role-notice";
import { Recorder } from "./recorder";

export default async function RecordPage({ params }: PageProps<"/classes/[classId]/record">) {
  const { classId } = await params;
  const user = await requireSession();
  if (user.role !== "teacher") return <WrongRoleNotice intendedRole="teacher" backHref={`/classes/${classId}`} />;

  return (
    <>
      <ScreenHeader title="Record a class" subtitle="Echo transcribes as you teach. Publish when you're done." />

      {!getSpeechToText().isConfigured() && (
        <KeyNotSetNotice title="Speech-to-text key not set">
          Echo will still save your recording, but it can&apos;t transcribe it until the server has a speech-to-text key.
        </KeyNotSetNotice>
      )}

      <Recorder classId={classId} />
    </>
  );
}
