"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  FOLLOW_UP_KINDS,
  HEARING_FAILURES_BEFORE_TEXT_INPUT,
  type FollowUpKind,
  type HomeLanguage,
} from "@/contracts/enums";
import { QuestionText, type AskQuestionRequest } from "@/contracts/questions";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { primaryButton, textInput } from "@/components/styles";
import { askQuestion, requestTextbookAnswer, transcribeQuestion } from "./api-client";
import { FOLLOW_UP_LABELS, NOT_COVERED_LINE, NOT_HEARD_LINE } from "./ask-copy";
import { echoBubble } from "./bubble-styles";
import { QuestionEntry, type AskedQuestion, type Reply } from "./question-entry";
import { MicButton } from "./mic-button";
import { isHeardClearly } from "./question-text";
import { useLecturePlayback } from "./use-lecture-playback";
import type { MicNotice } from "./use-hold-to-talk";
import { useSpeech } from "./use-speech";

type EntryContent =
  | { kind: "hearing" }
  | { kind: "note"; text: string }
  | { kind: "question"; question: AskedQuestion };
type Entry = EntryContent & { id: number };

const MIC_NOTICES: Record<MicNotice, string> = {
  ready: "The mic is ready. Hold it while you speak.",
  too_short: "Keep holding the mic while you speak, then let go.",
  permission_denied: "Echo needs the microphone. Allow it in your browser settings, or type your question.",
  unsupported: "This browser can't record audio here. Type your question instead.",
};

function newQuestionEntry(heardText: string, finalText: string): EntryContent {
  return {
    kind: "question",
    question: { heardText, draft: finalText, askedText: finalText, followUp: null, reply: { status: "waiting" } },
  };
}

type AskConversationProps = {
  classId: string;
  canHear: boolean;
  /** The language the student added alongside English, used to pick a voice. */
  homeLanguage: HomeLanguage | null;
};

export function AskConversation({ classId, canHear }: AskConversationProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [hearingFailures, setHearingFailures] = useState(0);
  const [speechToTextMissing, setSpeechToTextMissing] = useState(!canHear);
  const [micNotice, setMicNotice] = useState<MicNotice | null>(null);
  const [micUnavailable, setMicUnavailable] = useState(false);
  const [typedQuestion, setTypedQuestion] = useState("");
  const nextEntryId = useRef(0);
  const conversationList = useRef<HTMLOListElement>(null);
  const speech = useSpeech();
  const { audioRef, audioEvents, playback, toggle: togglePlayback, pause: pausePlayback } = useLecturePlayback();

  const offerTextInput =
    speechToTextMissing || micUnavailable || hearingFailures >= HEARING_FAILURES_BEFORE_TEXT_INPUT;
  const latestReply = entries.findLast((entry) => entry.kind === "question")?.question.reply;
  const latestAnsweredQuestionId = latestReply?.status === "answered" ? latestReply.questionId : null;

  const latestReplyStatus = latestReply?.status;
  useEffect(() => {
    conversationList.current?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [entries.length, latestReplyStatus]);

  function addEntry(content: EntryContent): number {
    const id = nextEntryId.current++;
    setEntries((current) => [...current, { ...content, id }]);
    return id;
  }

  function replaceEntry(id: number, content: EntryContent) {
    setEntries((current) => current.map((existing) => (existing.id === id ? { ...content, id } : existing)));
  }

  function updateQuestion(id: number, update: (question: AskedQuestion) => AskedQuestion) {
    setEntries((current) =>
      current.map((entry) =>
        entry.id === id && entry.kind === "question" ? { ...entry, question: update(entry.question) } : entry,
      ),
    );
  }

  function setReply(id: number, reply: Reply) {
    updateQuestion(id, (question) => ({ ...question, reply }));
  }

  async function send(id: number, request: AskQuestionRequest) {
    updateQuestion(id, (question) => ({ ...question, askedText: request.finalText, reply: { status: "waiting" } }));
    const result = await askQuestion(classId, request);
    if (!result.ok) {
      setReply(id, { status: "failed", failure: result.failure });
      return;
    }

    const { questionId, answer } = result.data;
    if (answer.kind === "not_covered") {
      setReply(id, { status: "not_covered", questionId, offer: "open", error: null });
      speech.speak(String(id), NOT_COVERED_LINE);
      return;
    }
    setReply(id, { status: "answered", questionId, answer });
    speech.speak(String(id), answer.text);
  }

  function askNewQuestion(id: number, heardText: string, finalText: string) {
    void send(id, { heardText, finalText, parentQuestionId: null, followUp: null });
  }

  function countHearingFailure(id: number, text: string) {
    replaceEntry(id, { kind: "note", text });
    setHearingFailures((count) => count + 1);
  }

  async function handleRecorded(audio: Blob) {
    const id = addEntry({ kind: "hearing" });
    const result = await transcribeQuestion(classId, audio);
    if (!result.ok) {
      if (result.failure.code === "key_not_set") {
        setSpeechToTextMissing(true);
        setEntries((current) => current.filter((entry) => entry.id !== id));
      } else {
        countHearingFailure(id, result.failure.message);
      }
      return;
    }

    const { heardText, correctedText } = result.data;
    if (!isHeardClearly(correctedText)) {
      countHearingFailure(id, NOT_HEARD_LINE);
      return;
    }
    replaceEntry(id, newQuestionEntry(heardText, correctedText));
    askNewQuestion(id, heardText, correctedText);
  }

  function handleTypedQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = typedQuestion.trim();
    if (!text) return;
    setTypedQuestion("");
    askNewQuestion(addEntry(newQuestionEntry("", text)), "", text);
  }

  function askAgain(id: number, question: AskedQuestion) {
    const finalText = question.draft.trim();
    if (!finalText) return;
    void send(id, {
      heardText: question.heardText,
      finalText,
      parentQuestionId: question.followUp?.parentQuestionId ?? null,
      followUp: question.followUp?.kind ?? null,
    });
  }

  function followUp(parentQuestionId: string, kind: FollowUpKind) {
    speech.stop();
    const label = FOLLOW_UP_LABELS[kind];
    const id = addEntry({
      kind: "question",
      question: {
        heardText: "",
        draft: label,
        askedText: label,
        followUp: { parentQuestionId, kind },
        reply: { status: "waiting" },
      },
    });
    void send(id, { heardText: "", finalText: label, parentQuestionId, followUp: kind });
  }

  async function answerFromTextbook(id: number, questionId: string) {
    setReply(id, { status: "not_covered", questionId, offer: "fetching", error: null });
    const result = await requestTextbookAnswer(questionId);
    if (!result.ok) {
      setReply(id, { status: "not_covered", questionId, offer: "open", error: result.failure.message });
      return;
    }
    setReply(id, { status: "answered", questionId, answer: result.data.answer });
    speech.speak(String(id), result.data.answer.text);
  }

  function declineTextbook(id: number, questionId: string) {
    speech.stop();
    setReply(id, { status: "not_covered", questionId, offer: "declined", error: null });
  }

  function handleMicPress() {
    speech.stop();
    pausePlayback();
    setMicNotice(null);
  }

  function handleMicNotice(notice: MicNotice) {
    setMicNotice(notice);
    if (notice === "permission_denied" || notice === "unsupported") setMicUnavailable(true);
  }

  return (
    <>
      {speechToTextMissing && (
        <KeyNotSetNotice title="Speech-to-text key not set">
          Echo can&apos;t hear questions until the server has a speech-to-text key. Type your question instead.
        </KeyNotSetNotice>
      )}

      <ol ref={conversationList} aria-label="Conversation" aria-live="polite" className="space-y-4">
        {entries.map((entry) => (
          <li key={entry.id} className="scroll-mb-64">
            {entry.kind === "hearing" && <p className={`${echoBubble} text-ink-soft`}>Listening to your question…</p>}
            {entry.kind === "note" && <p className={echoBubble}>{entry.text}</p>}
            {entry.kind === "question" && (
              <QuestionEntry
                entryId={entry.id}
                question={entry.question}
                isSpeaking={speech.speakingKey === String(entry.id)}
                playback={playback}
                onStopSpeaking={speech.stop}
                onPlayReference={(key, reference) => {
                  speech.stop();
                  void togglePlayback(key, reference);
                }}
                onDraftChange={(draft) => updateQuestion(entry.id, (question) => ({ ...question, draft }))}
                onAskAgain={() => askAgain(entry.id, entry.question)}
                onTextbookAnswer={(questionId) => void answerFromTextbook(entry.id, questionId)}
                onDeclineTextbook={(questionId) => declineTextbook(entry.id, questionId)}
              />
            )}
          </li>
        ))}
      </ol>

      {latestAnsweredQuestionId && (
        <ul aria-label="Follow-up questions" className="flex flex-wrap gap-2">
          {FOLLOW_UP_KINDS.map((kind) => (
            <li key={kind}>
              <button
                type="button"
                onClick={() => followUp(latestAnsweredQuestionId, kind)}
                className="min-h-11 rounded-full border border-accent/40 bg-paper-raised px-4 text-sm font-medium text-accent-deep hover:bg-accent-soft"
              >
                {FOLLOW_UP_LABELS[kind]}
              </button>
            </li>
          ))}
        </ul>
      )}

      <audio
        ref={audioRef}
        preload="none"
        className="hidden"
        onPlaying={audioEvents.onPlaying}
        onPause={audioEvents.onPause}
        onEnded={audioEvents.onEnded}
        onError={audioEvents.onError}
      />

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 -mx-4 space-y-3 bg-linear-to-t from-paper from-70% to-transparent px-4 pt-6 pb-2">
        {offerTextInput && (
          <form onSubmit={handleTypedQuestion} className="flex gap-2">
            <label htmlFor="typed-question" className="sr-only">
              Type your question
            </label>
            <input
              id="typed-question"
              value={typedQuestion}
              onChange={(event) => setTypedQuestion(event.target.value)}
              maxLength={QuestionText.maxLength ?? undefined}
              placeholder="Type your question"
              className={textInput}
            />
            <button type="submit" disabled={!typedQuestion.trim()} className={primaryButton}>
              Ask
            </button>
          </form>
        )}
        {!speechToTextMissing && (
          <MicButton onPress={handleMicPress} onRecorded={handleRecorded} onNotice={handleMicNotice} />
        )}
        {micNotice && (
          <p role="status" className="text-center text-sm text-ink-soft">
            {MIC_NOTICES[micNotice]}
          </p>
        )}
      </div>
    </>
  );
}
