import { useCallback, useEffect, useRef, useState } from "react";
import { SILENT_HOLD_PROMPT_MS } from "@/contracts/enums";
import { SPEECH_DETECTION, createSpeechDetector, levelOf, pickRecorderMimeType } from "../audio-capture";

const MIN_RECORDING_MS = 600;
const LEVEL_INTERVAL_MS = 60;
export const LEVEL_HISTORY_LENGTH = 24;
/** A hold this long is let go for the student; no question takes a minute to say. */
const MAX_HOLD_MS = 60_000;
/**
 * When permission arrives after the student let go, the mic stays open this long so their next press records at once.
 * It closes after every recording: an open mic makes phones play Echo's spoken answer quietly through the earpiece.
 */
const WARM_MIC_IDLE_MS = 20_000;
/** A short buzz tells the student recording has started, so they don't speak before it does. */
const RECORDING_STARTED_VIBRATION_MS = 30;

export type MicPhase = "idle" | "awaiting_permission" | "recording";
/** Why a press produced no recording; "ready" means permission arrived after the student let go. */
export type MicNotice = "ready" | "unsupported" | "permission_denied" | "too_short";

export interface HoldToTalkCallbacks {
  onRecorded(audio: Blob): void;
  /** The student held the mic long enough but never spoke; nothing is uploaded. */
  onNoSpeech(): void;
  onNotice(notice: MicNotice): void;
}

interface Recording {
  startedAt: number;
  heardSpeech(): boolean;
  finish(): Promise<Blob>;
  discard(): void;
}

export function useHoldToTalk(callbacks: HoldToTalkCallbacks) {
  const [phase, setPhase] = useState<MicPhase>("idle");
  const [levels, setLevels] = useState<number[]>([]);
  const [silentTooLong, setSilentTooLong] = useState(false);
  const holding = useRef(false);
  const pressCount = useRef(0);
  const recording = useRef<Recording | null>(null);
  const maxHoldTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const warmMic = useRef<{ stream: MediaStream; idleTimer: ReturnType<typeof setTimeout> | undefined } | null>(null);
  const mounted = useRef(false);
  const latestCallbacks = useRef(callbacks);

  useEffect(() => {
    latestCallbacks.current = callbacks;
  });

  const closeMic = useCallback(() => {
    const warm = warmMic.current;
    if (!warm) return;
    warmMic.current = null;
    clearTimeout(warm.idleTimer);
    stopTracks(warm.stream);
  }, []);

  const keepMicWarm = useCallback(
    (stream: MediaStream) => {
      if (warmMic.current?.stream === stream) clearTimeout(warmMic.current.idleTimer);
      else closeMic();
      if (!mounted.current || document.visibilityState === "hidden") {
        warmMic.current = null;
        stopTracks(stream);
        return;
      }
      warmMic.current = { stream, idleTimer: setTimeout(closeMic, WARM_MIC_IDLE_MS) };
    },
    [closeMic],
  );

  const release = useCallback(() => {
    if (!holding.current) return;
    holding.current = false;
    clearTimeout(maxHoldTimer.current);
    const finished = recording.current;
    if (!finished) return;
    recording.current = null;
    setPhase("idle");
    setLevels([]);
    setSilentTooLong(false);

    const heldMs = performance.now() - finished.startedAt;
    const heardSpeech = finished.heardSpeech();
    void finished.finish().then((audio) => {
      if (heldMs < MIN_RECORDING_MS || audio.size === 0) latestCallbacks.current.onNotice("too_short");
      else if (!heardSpeech) latestCallbacks.current.onNoSpeech();
      else latestCallbacks.current.onRecorded(audio);
    });
  }, []);

  useEffect(() => {
    mounted.current = true;
    const releaseWhenHidden = () => {
      if (document.visibilityState !== "hidden") return;
      release();
      closeMic();
    };
    document.addEventListener("visibilitychange", releaseWhenHidden);
    return () => {
      mounted.current = false;
      document.removeEventListener("visibilitychange", releaseWhenHidden);
      clearTimeout(maxHoldTimer.current);
      recording.current?.discard();
      recording.current = null;
      closeMic();
    };
  }, [release, closeMic]);

  const press = useCallback(async () => {
    if (holding.current) return;
    holding.current = true;
    const thisPress = ++pressCount.current;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      holding.current = false;
      latestCallbacks.current.onNotice("unsupported");
      return;
    }

    let stream = warmMic.current && isLive(warmMic.current.stream) ? warmMic.current.stream : null;
    if (!stream) {
      closeMic();
      setPhase("awaiting_permission");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (error) {
        if (!mounted.current) return;
        if (thisPress === pressCount.current) {
          holding.current = false;
          setPhase("idle");
        }
        const denied =
          error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
        latestCallbacks.current.onNotice(denied ? "permission_denied" : "unsupported");
        return;
      }
      if (!mounted.current) {
        stopTracks(stream);
        return;
      }
      keepMicWarm(stream);
      if (thisPress !== pressCount.current || !holding.current) {
        if (thisPress === pressCount.current) {
          setPhase("idle");
          latestCallbacks.current.onNotice("ready");
        }
        return;
      }
    }

    try {
      clearTimeout(warmMic.current?.idleTimer);
      recording.current = startRecording(
        stream,
        (level) => setLevels((previous) => [...previous.slice(1 - LEVEL_HISTORY_LENGTH), level]),
        () => setSilentTooLong(true),
        closeMic,
      );
      setPhase("recording");
      navigator.vibrate?.(RECORDING_STARTED_VIBRATION_MS);
      maxHoldTimer.current = setTimeout(release, MAX_HOLD_MS);
    } catch {
      closeMic();
      holding.current = false;
      setPhase("idle");
      latestCallbacks.current.onNotice("unsupported");
    }
  }, [closeMic, keepMicWarm, release]);

  return { phase, levels, silentTooLong, press, release };
}

function startRecording(
  stream: MediaStream,
  onLevel: (level: number) => void,
  onSilentTooLong: () => void,
  onStopped: () => void,
): Recording {
  const mimeType = pickRecorderMimeType((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });

  const audioContext = new AudioContext();
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  audioContext.createMediaStreamSource(stream).connect(analyser);
  void audioContext.resume();
  const samples = new Uint8Array(analyser.fftSize);
  const speech = createSpeechDetector(SPEECH_DETECTION);
  let promptedToSpeak = false;
  let lastLevelAt = 0;
  let frame = requestAnimationFrame(function measure(now) {
    if (now - lastLevelAt >= LEVEL_INTERVAL_MS) {
      lastLevelAt = now;
      analyser.getByteTimeDomainData(samples);
      const level = levelOf(samples);
      speech.observe(level, now);
      onLevel(level);
      if (!promptedToSpeak && !speech.heardSpeech() && speech.quietForMs(now) >= SILENT_HOLD_PROMPT_MS) {
        promptedToSpeak = true;
        onSilentTooLong();
      }
    }
    frame = requestAnimationFrame(measure);
  });

  const stopMeasuring = () => {
    cancelAnimationFrame(frame);
    void audioContext.close();
    onStopped();
  };

  recorder.start();
  return {
    startedAt: performance.now(),
    heardSpeech: () => speech.heardSpeech(),
    finish: () =>
      new Promise((resolve) => {
        recorder.addEventListener("stop", () => {
          stopMeasuring();
          resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
        });
        recorder.stop();
      }),
    discard: () => {
      if (recorder.state !== "inactive") recorder.stop();
      stopMeasuring();
    },
  };
}

function isLive(stream: MediaStream): boolean {
  return stream.getAudioTracks().some((track) => track.readyState === "live");
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}
