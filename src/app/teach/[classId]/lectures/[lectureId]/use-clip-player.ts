import { useEffect, useRef, useState } from "react";
import type { AudioChunk } from "@/contracts/lines";
import { clipStart, reachedClipEnd, type ClipRange } from "./clip-range";

type PlayingClip = { chunks: readonly AudioChunk[]; chunkIndex: number; endMs: number };

/**
 * One audio element that plays one clip of the lecture at a time, across its stored files. `playingKey` names the clip
 * that is playing, so its Listen button can turn into Stop.
 */
export function useClipPlayer(audio: readonly AudioChunk[]) {
  const elementRef = useRef<HTMLAudioElement | null>(null);
  const clipRef = useRef<PlayingClip | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  useEffect(() => {
    const element = elementRef;
    return () => element.current?.pause();
  }, []);

  function stop() {
    clipRef.current = null;
    elementRef.current?.pause();
    setPlayingKey(null);
  }

  /** A play that a newer clip replaced rejects as it is aborted; only a failure of the clip still playing stops it. */
  function playChunk(element: HTMLAudioElement, chunk: AudioChunk, offsetSeconds: number) {
    const playing = clipRef.current;
    element.src = chunk.audioUrl;
    element.currentTime = offsetSeconds;
    element.play().catch(() => {
      if (clipRef.current === playing) stop();
    });
  }

  function onTimeUpdate(this: HTMLAudioElement) {
    const clip = clipRef.current;
    const chunk = clip?.chunks[clip.chunkIndex];
    if (clip && chunk && reachedClipEnd(chunk, this.currentTime, clip.endMs)) stop();
  }

  function onEnded(this: HTMLAudioElement) {
    const clip = clipRef.current;
    const next = clip?.chunks[clip.chunkIndex + 1];
    if (!clip || !next || next.startMs >= clip.endMs) {
      stop();
      return;
    }
    clipRef.current = { ...clip, chunkIndex: clip.chunkIndex + 1 };
    playChunk(this, next, 0);
  }

  function audioElement(): HTMLAudioElement {
    if (elementRef.current) return elementRef.current;
    const element = new Audio();
    element.addEventListener("timeupdate", onTimeUpdate);
    element.addEventListener("ended", onEnded);
    element.addEventListener("error", stop);
    elementRef.current = element;
    return element;
  }

  function toggle(key: string, range: ClipRange) {
    if (playingKey === key) {
      stop();
      return;
    }
    const start = clipStart(audio, range.startMs);
    const chunk = start && audio[start.chunkIndex];
    if (!start || !chunk) return;
    clipRef.current = { chunks: audio, chunkIndex: start.chunkIndex, endMs: range.endMs };
    setPlayingKey(key);
    playChunk(audioElement(), chunk, start.offsetSeconds);
  }

  return {
    playingKey,
    toggle,
    stop,
    canPlay: (range: ClipRange) => clipStart(audio, range.startMs) !== null,
  };
}
