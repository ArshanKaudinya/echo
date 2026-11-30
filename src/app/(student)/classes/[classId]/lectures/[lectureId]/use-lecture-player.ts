import { useEffect, useRef, useState, type ComponentProps } from "react";
import type { AudioChunk } from "@/contracts/lines";
import { useToast } from "@/components/ui/toast";
import { useMessages } from "@/i18n/i18n-provider";
import { nextAudioStatus, type AudioEvent } from "./audio-status";
import { createChunkBlobCache } from "./chunk-blob-cache";
import type { AudioStatus, LecturePlayer, PlaybackSpeed, PositionChange, PositionStore } from "./player-types";
import { durationOf, locate, positionOf } from "./timeline";

const SKIP_BACK_MS = 10_000;
const NEXT_SPEED: Record<PlaybackSpeed, PlaybackSpeed> = { 1: 1.5, 1.5: 2, 2: 1 };

type AudioProps = Pick<
  ComponentProps<"audio">,
  | "ref"
  | "preload"
  | "onTimeUpdate"
  | "onLoadedMetadata"
  | "onEnded"
  | "onPlay"
  | "onPause"
  | "onError"
  | "onWaiting"
  | "onStalled"
  | "onCanPlay"
  | "onPlaying"
>;

/**
 * Plays a lecture's chunks as one timeline through a single `<audio>`; the screen renders `<audio {...audioProps} />`.
 * `chunks` must describe the same audio for the player's lifetime.
 * Nothing is downloaded until the student plays, and the next chunk is fetched ahead only while playing.
 */
export function useLecturePlayer({
  chunks,
  initialPositionMs,
}: {
  chunks: AudioChunk[];
  initialPositionMs: number;
}): LecturePlayer & { audioProps: AudioProps } {
  const durationMs = durationOf(chunks);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [{ store: position, publish }] = useState(() => createPositionStore(snap(chunks, initialPositionMs)));
  const [blobs] = useState(createChunkBlobCache);
  const [playing, setPlaying] = useState(false);
  const [audioStatus, setAudioStatus] = useState<AudioStatus>("ready");
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [inClip, setInClip] = useState(false);
  const showToast = useToast();
  const m = useMessages().player;

  const intendsToPlay = useRef(false);
  /** The chunk the playhead is in. */
  const cursorIndex = useRef(locate(chunks, initialPositionMs)?.index ?? 0);
  /** The chunk whose file is in the element; null before the first play and after a failed load. */
  const loadedIndex = useRef<number | null>(null);
  /** Applied once the loaded file's metadata arrives. */
  const pendingOffsetMs = useRef<number | null>(null);
  /** Bumped by every load, so a chunk that finishes downloading after a newer seek is not loaded. */
  const loadGeneration = useRef(0);
  /** Where the playing clip stops; null once it has stopped, or with no clip. */
  const clipEndMs = useRef<number | null>(null);

  useEffect(() => () => blobs.clear(), [blobs]);

  function report(event: AudioEvent) {
    const intends = intendsToPlay.current;
    setAudioStatus((current) => nextAudioStatus(current, event, intends));
  }

  function setIntent(play: boolean) {
    intendsToPlay.current = play;
    setPlaying(play);
    if (!play) report("paused");
  }

  function playElement(audio: HTMLAudioElement) {
    audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setIntent(false);
    });
  }

  function loadChunk(index: number, offsetMs: number) {
    const audio = audioRef.current;
    const chunk = chunks[index];
    if (!audio || !chunk) return;
    loadGeneration.current += 1;
    cursorIndex.current = index;
    loadedIndex.current = index;
    pendingOffsetMs.current = offsetMs > 0 ? offsetMs : null;

    const rate = audio.playbackRate;
    audio.src = blobs.get(chunk.audioUrl) ?? chunk.audioUrl;
    audio.playbackRate = rate;
    if (intendsToPlay.current) {
      playElement(audio);
      prefetchNext(index);
    } else {
      blobs.keep([chunk.audioUrl]);
    }
  }

  function prefetchNext(index: number) {
    const chunk = chunks[index]!;
    const next = chunks[index + 1];
    blobs.keep(next ? [chunk.audioUrl, next.audioUrl] : [chunk.audioUrl]);
    if (next) void blobs.load(next.audioUrl);
  }

  /** WebM from MediaRecorder has no cues, so a mid-file start waits for the whole file unless it is already here. */
  function switchToChunk(index: number, offsetMs: number) {
    const chunk = chunks[index];
    if (!chunk) return;
    if (offsetMs === 0 || blobs.get(chunk.audioUrl)) {
      loadChunk(index, offsetMs);
      return;
    }
    const generation = ++loadGeneration.current;
    cursorIndex.current = index;
    report("waiting");
    audioRef.current?.pause();
    blobs.keep([chunk.audioUrl]);
    void blobs.load(chunk.audioUrl).then(() => {
      if (generation === loadGeneration.current) loadChunk(index, offsetMs);
    });
  }

  function leaveClip() {
    clipEndMs.current = null;
    setInClip(false);
  }

  function seek(positionMs: number) {
    leaveClip();
    moveTo(positionMs);
  }

  function moveTo(positionMs: number) {
    const target = locate(chunks, Math.min(Math.max(positionMs, 0), durationMs));
    const audio = audioRef.current;
    if (!target || !audio) return;
    publish(positionOf(chunks, target.index, target.offsetMs), "jump");

    if (!intendsToPlay.current) {
      moveWhilePaused(audio, target.index, target.offsetMs);
      return;
    }
    if (loadedIndex.current !== target.index || cursorIndex.current !== target.index) {
      switchToChunk(target.index, target.offsetMs);
      return;
    }
    placeInLoadedChunk(audio, target.offsetMs);
  }

  /** Downloads nothing: the next play fetches the chunk the playhead is in. */
  function moveWhilePaused(audio: HTMLAudioElement, index: number, offsetMs: number) {
    loadGeneration.current += 1;
    cursorIndex.current = index;
    const loaded = loadedIndex.current === null ? null : chunks[loadedIndex.current]!;
    const target = chunks[index]!;
    blobs.keep(loaded && loaded !== target ? [loaded.audioUrl, target.audioUrl] : [target.audioUrl]);
    if (loadedIndex.current === index) placeInLoadedChunk(audio, offsetMs);
  }

  function placeInLoadedChunk(audio: HTMLAudioElement, offsetMs: number) {
    if (audio.readyState >= audio.HAVE_METADATA) audio.currentTime = offsetMs / 1000;
    else pendingOffsetMs.current = offsetMs;
  }

  function play() {
    const audio = audioRef.current;
    if (!audio || chunks.length === 0) return;
    if (clipEndMs.current === null) setInClip(false);
    setIntent(true);
    if (position.getPositionMs() >= durationMs) {
      publish(0, "jump");
      loadChunk(0, 0);
      return;
    }
    if (audioStatus === "failed") {
      reloadCurrentChunk();
      return;
    }
    const index = cursorIndex.current;
    if (loadedIndex.current !== index) {
      switchToChunk(index, position.getPositionMs() - chunks[index]!.startMs);
      return;
    }
    playElement(audio);
    prefetchNext(index);
  }

  /** After an error the element's file is dead, and a cached copy may be the broken one, so the chunk is fetched afresh. */
  function reloadCurrentChunk() {
    const index = cursorIndex.current;
    const chunk = chunks[index]!;
    blobs.evict(chunk.audioUrl);
    loadedIndex.current = null;
    report("waiting");
    switchToChunk(index, position.getPositionMs() - chunk.startMs);
  }

  function pause() {
    setIntent(false);
    audioRef.current?.pause();
  }

  function playRange(startMs: number, endMs: number) {
    clipEndMs.current = endMs;
    setInClip(true);
    moveTo(startMs);
    if (!intendsToPlay.current) play();
  }

  function keepListening() {
    leaveClip();
    if (!intendsToPlay.current) play();
  }

  function stopAtClipEnd(positionMs: number) {
    const endMs = clipEndMs.current;
    if (endMs === null || positionMs < endMs) return;
    clipEndMs.current = null;
    pause();
  }

  function cycleSpeed() {
    const next = NEXT_SPEED[speed];
    setSpeed(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }

  const audioProps: AudioProps = {
    ref: audioRef,
    preload: "auto",
    onLoadedMetadata: (event) => {
      const offsetMs = pendingOffsetMs.current;
      if (offsetMs === null) return;
      pendingOffsetMs.current = null;
      event.currentTarget.currentTime = offsetMs / 1000;
    },
    onTimeUpdate: (event) => {
      const index = loadedIndex.current;
      if (index === null || index !== cursorIndex.current || pendingOffsetMs.current !== null) return;
      const chunk = chunks[index]!;
      const positionMs = Math.min(chunk.startMs + event.currentTarget.currentTime * 1000, chunk.endMs);
      publish(positionMs, "playback");
      stopAtClipEnd(positionMs);
    },
    onEnded: () => {
      const next = (loadedIndex.current ?? 0) + 1;
      if (next < chunks.length) {
        loadChunk(next, 0);
        return;
      }
      setIntent(false);
      clipEndMs.current = null;
      publish(durationMs, "playback");
    },
    onPlay: () => {
      if (!intendsToPlay.current) setIntent(true);
    },
    onPause: (event) => {
      const audio = event.currentTarget;
      const pausedByUs = !audio.paused || audio.ended || loadedIndex.current !== cursorIndex.current;
      if (!pausedByUs) setIntent(false);
    },
    onWaiting: () => report("waiting"),
    onStalled: (event) => {
      if (event.currentTarget.readyState < event.currentTarget.HAVE_FUTURE_DATA) report("waiting");
    },
    onCanPlay: () => report("flowing"),
    onPlaying: () => report("flowing"),
    onError: () => {
      report("failed");
      setIntent(false);
      showToast(m.loadFailed);
    },
  };

  return {
    state: { durationMs, playing, audio: audioStatus, speed, inClip },
    position,
    controls: {
      seek,
      playRange,
      keepListening,
      play,
      pause,
      toggle: () => (intendsToPlay.current ? pause() : play()),
      skipBack: () => seek(position.getPositionMs() - SKIP_BACK_MS),
      cycleSpeed,
    },
    audioProps,
  };
}

function snap(chunks: AudioChunk[], positionMs: number): number {
  const target = locate(chunks, Math.max(positionMs, 0));
  return target ? positionOf(chunks, target.index, target.offsetMs) : 0;
}

function createPositionStore(initialMs: number): {
  store: PositionStore;
  publish: (positionMs: number, change: PositionChange) => void;
} {
  let positionMs = initialMs;
  const listeners = new Set<(change: PositionChange) => void>();
  return {
    store: {
      getPositionMs: () => positionMs,
      subscribe: (onChange) => {
        listeners.add(onChange);
        return () => {
          listeners.delete(onChange);
        };
      },
    },
    publish: (next, change) => {
      if (next === positionMs) return;
      positionMs = next;
      for (const listener of listeners) listener(change);
    },
  };
}
