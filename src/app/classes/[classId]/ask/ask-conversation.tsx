"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  FOLLOW_UP_KINDS,
  HEARING_FAILURES_BEFORE_TEXT_INPUT,
  type FollowUpKind,
  type HomeLanguage,
} from "@/contracts/enums";
import { QuestionText, type AskQuestionRequest, type GlossaryAmbiguity } from "@/contracts/questions";
import type { ApiCall } from "@/app/call-api";
import { KeyNotSetNotice } from "@/components/key-not-set-notice";
import { primaryButton, textInput } from "@/components/styles";
import { waitForRetry } from "@/app/_shared/retry";
import { askQuestion, postDoubt, requestTextbookAnswer, transcribeQuestion } from "./api-client";
import {
  DECLINED_TEXTBOOK_LINE,
  FOLLOW_UP_LABELS,
  MISHEARD_LINE,
  NOT_COVERED_LINE,
  NOT_HEARD_LINE,
  POST_DOUBT_PROMPT,
  POSTED_DOUBT_LINE,
  PRIVATE_DOUBT_LINE,
  QUEUED_OFFLINE_LINE,
  didYouMeanPrompt,
} from "./ask-copy";
import { echoBubble } from "./bubble-styles";
import { arrangeReferences } from "./builds-on";
import {
  findOpenPrompt,
  type AskedQuestion,
  type DoubtOffer,
  type Entry,
  type EntryContent,
  type OpenPrompt,
  type Reply,
  type SpokenAnswer,
} from "./conversation";
import { spokenCandidate, withCandidate } from "./did-you-mean";
import { MicButton } from "./mic-button";
import { QuestionEntry } from "./question-entry";
import { isHeardClearly } from "./question-text";
import { classifyReply, type ReplyIntent } from "./reply-intent";
import { sendWhenOnline } from "./send-when-online";
import { speechLanguageOf } from "./speech-language";
import type { MicNotice } from "@/app/_shared/use-hold-to-talk";
import { useLecturePlayback } from "./use-lecture-playback";
import { useSpeech } from "./use-speech";

const MIC_NOTICES: Record<MicNotice, string> = {
  ready: "The mic is ready. Hold it while you speak.",
  too_short: "Keep holding the mic while you speak, then let go.",
  permission_denied: "Echo needs the microphone. Allow it in your browser settings, or type your question.",
  unsupported: "This browser can't record audio here. Type your question instead.",
};

function newQuestion(heardText: string, finalText: string, ambiguity: GlossaryAmbiguity | null): EntryContent {
  return {
    kind: "question",
    question: {
      heardText,
      draft: finalText,
      askedText: finalText,
      followUp: null,
      clarification: ambiguity && { ambiguity, said: null },
      reply: ambiguity ? { status: "unsent" } : { status: "waiting" },
      doubt: null,
    },
  };
}

function spokenLines(answer: SpokenAnswer): string[] {
  const buildsOn = answer.kind === "from_class" ? arrangeReferences(answer.references).buildsOnLine : null;
  return buildsOn ? [answer.text, buildsOn] : [answer.text];
}

type AskConversationProps = {
  classId: string;
  canHear: boolean;
  /** The language the student added alongside English, used to pick a voice. */
  homeLanguage: HomeLanguage | null;
};

export function AskConversation({ classId, canHear, homeLanguage }: AskConversationProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [hearingFailures, setHearingFailures] = useState(0);
  const [speechToTextMissing, setSpeechToTextMissing] = useState(!canHear);
  const [micNotice, setMicNotice] = useState<MicNotice | null>(null);
  const [micUnavailable, setMicUnavailable] = useState(false);
  const [typedQuestion, setTypedQuestion] = useState("");
  const nextEntryId = useRef(0);
  const latestEntries = useRef(entries);
  const mounted = useRef(false);
  const conversationList = useRef<HTMLOListElement>(null);
  const speech = useSpeech(homeLanguage);
  const { audioRef, audioEvents, playback, toggle: togglePlayback, pause: pausePlayback } = useLecturePlayback();

  const offerTextInput =
    speechToTextMissing || micUnavailable || hearingFailures >= HEARING_FAILURES_BEFORE_TEXT_INPUT;
  const openPrompt = findOpenPrompt(entries);
  const latestReply = entries.findLast((entry) => entry.kind === "question")?.question.reply;
  const latestAnsweredQuestionId = latestReply?.status === "answered" ? latestReply.questionId : null;

  useEffect(() => {
    latestEntries.current = entries;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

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

  function removeEntry(id: number) {
    setEntries((current) => current.filter((entry) => entry.id !== id));
  }

  function questionOf(id: number): AskedQuestion | null {
    const entry = latestEntries.current.find((candidate) => candidate.id === id);
    return entry?.kind === "question" ? entry.question : null;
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

  function setDoubt(id: number, doubt: DoubtOffer) {
    updateQuestion(id, (question) => ({ ...question, doubt }));
  }

  function untilReachable<T>(call: () => Promise<ApiCall<T>>, onQueued: () => void) {
    return sendWhenOnline(call, { wait: waitForRetry, onQueued, isWanted: () => mounted.current });
  }

  /** Offers to post a new question once it has settled; resolves the prompt to speak after Echo's reply, if any. */
  function offerDoubt(id: number): string[] {
    const question = questionOf(id);
    if (!question || question.followUp || question.doubt?.status === "posted") return [];
    setDoubt(id, { status: "offered" });
    return [POST_DOUBT_PROMPT];
  }

  async function send(id: number, request: AskQuestionRequest) {
    updateQuestion(id, (question) => ({
      ...question,
      askedText: request.finalText,
      reply: { status: "waiting" },
      doubt: question.doubt?.status === "posted" ? question.doubt : null,
    }));
    const result = await untilReachable(() => askQuestion(classId, request), () => setReply(id, { status: "queued" }));
    if (!result) return;
    if (!result.ok) {
      setReply(id, { status: "failed", failure: result.failure });
      return;
    }

    const { questionId, answer } = result.data;
    if (answer.kind === "not_covered") {
      setReply(id, { status: "not_covered", questionId, textbook: { status: "offered", error: null } });
      speech.speak(String(id), [NOT_COVERED_LINE]);
      return;
    }
    setReply(id, { status: "answered", questionId, answer });
    speech.speak(String(id), [...spokenLines(answer), ...offerDoubt(id)]);
  }

  /** Sends the question as it now reads; `said` answers an unanswered "Did you mean", else the text itself does. */
  function askDraft(id: number, said: string | null) {
    const question = questionOf(id);
    const finalText = question?.draft.trim();
    if (!question || !finalText) return;
    updateQuestion(id, (current) => ({
      ...current,
      clarification: current.clarification && {
        ...current.clarification,
        said: current.clarification.said ?? said ?? finalText,
      },
    }));
    void send(id, {
      heardText: question.heardText,
      finalText,
      parentQuestionId: question.followUp?.parentQuestionId ?? null,
      followUp: question.followUp?.kind ?? null,
    });
  }

  function chooseCandidate(id: number, candidate: string, said: string) {
    const question = questionOf(id);
    if (!question?.clarification) return;
    const finalText = withCandidate(question.draft, question.clarification.ambiguity, candidate);
    updateQuestion(id, (current) => ({
      ...current,
      draft: finalText,
      clarification: current.clarification && { ...current.clarification, said },
    }));
    void send(id, { heardText: question.heardText, finalText, parentQuestionId: null, followUp: null });
  }

  async function answerFromTextbook(id: number, questionId: string, said: string) {
    setReply(id, { status: "not_covered", questionId, textbook: { status: "fetching", said } });
    const result = await requestTextbookAnswer(questionId);
    if (!result.ok) {
      setReply(id, { status: "not_covered", questionId, textbook: { status: "offered", error: result.failure.message } });
      return;
    }
    setReply(id, { status: "answered", questionId, answer: result.data.answer });
    speech.speak(String(id), [result.data.answer.text, ...offerDoubt(id)]);
  }

  function declineTextbook(id: number, questionId: string, said: string) {
    setReply(id, { status: "not_covered", questionId, textbook: { status: "declined", said } });
    speech.speak(String(id), [DECLINED_TEXTBOOK_LINE, ...offerDoubt(id)]);
  }

  async function postToDoubtWall(id: number, questionId: string, said: string) {
    setDoubt(id, { status: "posting", said });
    const result = await postDoubt(classId, questionId);
    if (result.ok || result.failure.status === 409) {
      setDoubt(id, { status: "posted", said });
      speech.speak(String(id), [POSTED_DOUBT_LINE]);
      return;
    }
    setDoubt(id, { status: "failed", said, message: result.failure.message });
  }

  function keepDoubtPrivate(id: number, said: string) {
    setDoubt(id, { status: "declined", said });
    speech.speak(String(id), [PRIVATE_DOUBT_LINE]);
  }

  /** False when the reply means nothing for this prompt, e.g. "yes" to "Did you mean A or B?". */
  function answerPrompt(prompt: OpenPrompt, intent: Exclude<ReplyIntent, "wrong">, said: string): boolean {
    speech.stop();
    switch (prompt.kind) {
      case "did_you_mean":
        if (intent === "yes") return false;
        askDraft(prompt.entryId, said);
        return true;
      case "textbook":
        if (intent === "yes") void answerFromTextbook(prompt.entryId, prompt.questionId, said);
        else declineTextbook(prompt.entryId, prompt.questionId, said);
        return true;
      case "post_doubt":
        if (intent === "yes") void postToDoubtWall(prompt.entryId, prompt.questionId, said);
        else keepDoubtPrivate(prompt.entryId, said);
        return true;
    }
  }

  function countHearingFailure() {
    setHearingFailures((count) => count + 1);
  }

  function admitMishearing(id: number) {
    addEntry({ kind: "note", text: MISHEARD_LINE });
    countHearingFailure();
    document.getElementById(`question-${id}`)?.focus();
    speech.speak(`misheard-${id}`, [MISHEARD_LINE]);
  }

  /** Handles a reply to Echo instead of a new question; false when the text should be asked. */
  function handleReply(text: string): boolean {
    const said = text.trim();
    const intent = classifyReply(said);
    if (intent === "wrong") {
      const misheard = latestEntries.current.findLast((entry) => entry.kind === "question" && !entry.question.followUp);
      if (!misheard) return false;
      admitMishearing(misheard.id);
      return true;
    }

    const prompt = findOpenPrompt(latestEntries.current);
    if (!prompt) return false;
    if (prompt.kind === "did_you_mean") {
      const candidate = spokenCandidate(said, prompt.ambiguity.candidates);
      if (candidate) {
        chooseCandidate(prompt.entryId, candidate, said);
        return true;
      }
    }
    return intent !== null && answerPrompt(prompt, intent, said);
  }

  function askHeardQuestion(id: number, heardText: string, finalText: string, ambiguity: GlossaryAmbiguity | null) {
    replaceEntry(id, newQuestion(heardText, finalText, ambiguity));
    if (ambiguity) {
      speech.speak(String(id), [didYouMeanPrompt(ambiguity.candidates)]);
      return;
    }
    void send(id, { heardText, finalText, parentQuestionId: null, followUp: null });
  }

  async function handleRecorded(audio: Blob) {
    const id = addEntry({ kind: "hearing", queued: false });
    const result = await untilReachable(
      () => transcribeQuestion(classId, audio),
      () => replaceEntry(id, { kind: "hearing", queued: true }),
    );
    if (!result) return;
    if (!result.ok) {
      if (result.failure.code === "key_not_set") {
        setSpeechToTextMissing(true);
        removeEntry(id);
      } else {
        replaceEntry(id, { kind: "note", text: result.failure.message });
        countHearingFailure();
      }
      return;
    }

    const { heardText, correctedText, ambiguity } = result.data;
    if (handleReply(correctedText)) {
      removeEntry(id);
      return;
    }
    if (!isHeardClearly(correctedText)) {
      replaceEntry(id, { kind: "note", text: NOT_HEARD_LINE });
      countHearingFailure();
      return;
    }
    askHeardQuestion(id, heardText, correctedText, ambiguity);
  }

  function handleNoSpeech() {
    addEntry({ kind: "note", text: NOT_HEARD_LINE });
    countHearingFailure();
  }

  function handleTypedQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = typedQuestion.trim();
    if (!text) return;
    setTypedQuestion("");
    if (handleReply(text)) return;
    const id = addEntry(newQuestion("", text, null));
    void send(id, { heardText: "", finalText: text, parentQuestionId: null, followUp: null });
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
        clarification: null,
        reply: { status: "waiting" },
        doubt: null,
      },
    });
    void send(id, { heardText: "", finalText: label, parentQuestionId, followUp: kind });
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

  function voicelessLanguageOf(question: AskedQuestion) {
    if (question.reply.status !== "answered") return null;
    const language = speechLanguageOf(question.reply.answer.text, homeLanguage);
    return speech.voiceless.has(language) ? language : null;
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
            {entry.kind === "hearing" && (
              <p className={`${echoBubble} text-ink-soft`}>
                {entry.queued ? QUEUED_OFFLINE_LINE : "Listening to your question…"}
              </p>
            )}
            {entry.kind === "note" && <p className={echoBubble}>{entry.text}</p>}
            {entry.kind === "question" && (
              <QuestionEntry
                entryId={entry.id}
                question={entry.question}
                openPrompt={openPrompt?.entryId === entry.id ? openPrompt.kind : null}
                isSpeaking={speech.speakingKey === String(entry.id)}
                playback={playback}
                voicelessLanguage={voicelessLanguageOf(entry.question)}
                onStopSpeaking={speech.stop}
                onPlayReference={(key, reference) => {
                  speech.stop();
                  togglePlayback(key, reference);
                }}
                onDraftChange={(draft) => updateQuestion(entry.id, (question) => ({ ...question, draft }))}
                onAskAgain={() => askDraft(entry.id, null)}
                onAnswerPrompt={(intent, said) => {
                  if (openPrompt?.entryId === entry.id) answerPrompt(openPrompt, intent, said);
                }}
                onChooseCandidate={(candidate) => {
                  speech.stop();
                  chooseCandidate(entry.id, candidate, candidate);
                }}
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
          <MicButton
            onPress={handleMicPress}
            onRecorded={handleRecorded}
            onNoSpeech={handleNoSpeech}
            onNotice={handleMicNotice}
          />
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
