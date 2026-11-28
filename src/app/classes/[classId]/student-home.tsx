import { HOME_LANGUAGES, HOME_LANGUAGE_NAMES, type HomeLanguage } from "@/contracts/enums";
import { getEmbeddings, getLanguageModel, getSpeechToText } from "@/server/adapters";
import type { Lecture } from "@/contracts/lectures";
import type { SessionUser } from "@/contracts/session";
import { requireSession } from "@/server/auth/session";
import { listLectures } from "@/server/lectures/lectures";
import { findHomeLanguage } from "@/server/users/profile";
import { ComingSoon } from "@/components/coming-soon";
import { DatabaseUnavailableNotice } from "@/components/database-unavailable-notice";
import { EmptyState } from "@/components/empty-state";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { secondaryButton } from "@/components/styles";
import { AskConversation } from "./ask/ask-conversation";
import { echoBubble } from "./ask/bubble-styles";
import { formatDayMonth } from "../format";

export async function StudentHome({ classId }: { classId: string }) {
  const student = await requireSession();
  const loaded = await loadStudentHome(classId, student);
  const lectures = loaded?.lectures ?? null;

  return (
    <>
      <div className="flex justify-end">
        <HomeLanguagePicker />
      </div>

      <p className={`${echoBubble} font-serif text-xl`}>Hi, I&apos;m Echo. Hold the mic and ask anything from your classes.</p>

      <section aria-labelledby="published-lectures" className="space-y-3">
        <h2 id="published-lectures" className="font-serif text-xl font-semibold">
          Your teacher&apos;s classes
        </h2>
        {lectures === null ? (
          <DatabaseUnavailableNotice />
        ) : lectures.length === 0 ? (
          <EmptyState>Your teacher hasn&apos;t shared a class yet.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {lectures.map((lecture) => (
              <li key={lecture.id} className="flex items-baseline justify-between gap-3 rounded-2xl border border-line bg-paper-raised px-4 py-3">
                <span className="min-w-0 truncate font-medium">{lecture.topic}</span>
                <time dateTime={lecture.startedAt} className="shrink-0 text-sm text-ink-soft">
                  {formatDayMonth(lecture.startedAt)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!getLanguageModel().isConfigured() && (
        <KeyNotSetNotice title="Language-model key not set">
          Echo can&apos;t answer questions until the server has a language-model key.
        </KeyNotSetNotice>
      )}
      {!getEmbeddings().isConfigured() && (
        <KeyNotSetNotice title="Embeddings key not set">
          Echo can&apos;t search your classes until the server has an embeddings key.
        </KeyNotSetNotice>
      )}

      <AskConversation
        classId={classId}
        canHear={getSpeechToText().isConfigured()}
        homeLanguage={loaded?.homeLanguage ?? null}
      />
    </>
  );
}

type StudentHomeData = { lectures: Lecture[]; homeLanguage: HomeLanguage | null };

async function loadStudentHome(classId: string, student: SessionUser): Promise<StudentHomeData | null> {
  try {
    const [lectures, homeLanguage] = await Promise.all([
      listLectures(classId, student),
      findHomeLanguage(student.userId),
    ]);
    return { lectures, homeLanguage };
  } catch (error) {
    console.error("[student-home] could not load the student's home", error);
    return null;
  }
}

function HomeLanguagePicker() {
  return (
    <details className="relative">
      <summary className={`${secondaryButton} min-h-11 cursor-pointer list-none text-sm [&::-webkit-details-marker]:hidden`}>
        + Home language
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-56 space-y-2 rounded-2xl border border-line bg-paper-raised p-3 shadow-lg">
        <p className="text-sm text-ink-soft">Echo can also reply in your home language.</p>
        <ul className="grid grid-cols-2 gap-2">
          {HOME_LANGUAGES.map((language) => (
            <li key={language}>
              <button type="button" disabled className={`${secondaryButton} min-h-11 w-full px-2 text-sm`}>
                {HOME_LANGUAGE_NAMES[language]}
              </button>
            </li>
          ))}
        </ul>
        <ComingSoon />
      </div>
    </details>
  );
}
