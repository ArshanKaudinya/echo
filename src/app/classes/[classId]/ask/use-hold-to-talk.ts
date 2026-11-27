import { useCallback, useEffect, useRef, useState } from "react";
import { levelOf, pickRecorderMimeType } from "../audio-capture";

const MIN_RECORDING_MS = 600;
const LEVEL_INTERVAL_MS = 60;
export const LEVEL_HISTORY_LENGTH = 24;

export type MicPhase = "idle" | "awaiting_permission" | "recording";
/** Why a press produced no recording; "ready" means permission arrived after the student let go. */
export type MicNotice = "ready" | "unsupported" | "permission_denied" | "too_short";

interface Recording {
  startedAt: number;
  finish(): Promise<Blob>;
  discard(): void;
}

export function useHoldToTalk(onRecorded: (audio: Blob) => void, onNotice: (notice: MicNotice) => void) {
  const [phase, setPhase] = useState<MicPhase>("idle");
  const [levels, setLevels] = useState<number[]>([]);
  const holding = useRef(false);
  const pressCount = useRef(0);
  const recording = useRef<Recording | null>(null);
  const callbacks = useRef({ onRecorded, onNotice });

  useEffect(() => {
    callbacks.current = { onRecorded, onNotice };
  });

  useEffect(() => () => recording.current?.discard(), []);

  const press = useCallback(async () => {
    if (holding.current) return;
    holding.current = true;
    const thisPress = ++pressCount.current;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      holding.current = false;
      callbacks.current.onNotice("unsupported");
      return;
    }

    setPhase("awaiting_permission");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (thisPress === pressCount.current) {
        holding.current = false;
        setPhase("idle");
      }
      const denied = error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError");
      callbacks.current.onNotice(denied ? "permission_denied" : "unsupported");
      return;
    }

    if (thisPress !== pressCount.current || !holding.current) {
      stopTracks(stream);
      if (thisPress === pressCount.current) {
        setPhase("idle");
        callbacks.current.onNotice("ready");
      }
      return;
    }

    try {
      recording.current = startRecording(stream, (level) =>
        setLevels((previous) => [...previous.slice(1 - LEVEL_HISTORY_LENGTH), level]),
      );
      setPhase("recording");
    } catch {
      stopTracks(stream);
      holding.current = false;
      setPhase("idle");
      callbacks.current.onNotice("unsupported");
    }
  }, []);

  const release = useCallback(() => {
    if (!holding.current) return;
    holding.current = false;
    const finished = recording.current;
    if (!finished) return;
    recording.current = null;
    setPhase("idle");
    setLevels([]);

    const heldMs = performance.now() - finished.startedAt;
    void finished.finish().then((audio) => {
      if (heldMs < MIN_RECORDING_MS || audio.size === 0) callbacks.current.onNotice("too_short");
      else callbacks.current.onRecorded(audio);
    });
  }, []);

  return { phase, levels, press, release };
}

function startRecording(stream: MediaStream, onLevel: (level: number) => void): Recording {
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
  let lastLevelAt = 0;
  let frame = requestAnimationFrame(function measure(now) {
    if (now - lastLevelAt >= LEVEL_INTERVAL_MS) {
      lastLevelAt = now;
      analyser.getByteTimeDomainData(samples);
      onLevel(levelOf(samples));
    }
    frame = requestAnimationFrame(measure);
  });

  const releaseDevices = () => {
    cancelAnimationFrame(frame);
    stopTracks(stream);
    void audioContext.close();
  };

  recorder.start();
  return {
    startedAt: performance.now(),
    finish: () =>
      new Promise((resolve) => {
        recorder.addEventListener("stop", () => {
          releaseDevices();
          resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
        });
        recorder.stop();
      }),
    discard: () => {
      if (recorder.state !== "inactive") recorder.stop();
      releaseDevices();
    },
  };
}

/** 0 for silence, 1 for loud speech; time-domain bytes are centred on 128. */
function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}
