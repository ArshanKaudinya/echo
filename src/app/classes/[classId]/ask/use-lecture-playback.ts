import { useCallback, useRef, useState } from "react";
import type { AnswerReference } from "@/contracts/questions";
import { fetchLecture } from "./api-client";
import { playlistStartIndex } from "./playlist";

export type PlaybackStatus = "loading" | "playing" | "paused" | "failed";

/**
 * Plays a lecture from a reference through one audio element: the referenced segment at once, inside the tap as iOS
 * requires, then the segments after it, which are fetched meanwhile.
 */
export function useLecturePlayback() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const activeKey = useRef<string | null>(null);
  /** Segment files still to play; null while the lecture is being fetched. */
  const upNext = useRef<string[] | null>(null);
  /** The current file ended or failed before the rest of the lecture arrived. */
  const stalled = useRef<"ended" | "failed" | null>(null);
  /** iOS fires pause while a new file loads; that is not the student pausing. */
  const switchingFile = useRef(false);
  const [playback, setPlayback] = useState<{ key: string; status: PlaybackStatus } | null>(null);

  const setStatus = useCallback((key: string, status: PlaybackStatus) => {
    if (activeKey.current === key) setPlayback({ key, status });
  }, []);

  const playFile = useCallback(
    (key: string, url: string) => {
      const audio = audioRef.current;
      if (!audio) return;
      switchingFile.current = true;
      audio.src = url;
      audio.play().catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        switchingFile.current = false;
        setStatus(key, "failed");
      });
    },
    [setStatus],
  );

  const advance = useCallback(
    (key: string, because: "ended" | "failed") => {
      if (activeKey.current !== key) return;
      if (upNext.current === null) {
        stalled.current = because;
        return;
      }
      const next = upNext.current.shift();
      if (next) {
        playFile(key, next);
        return;
      }
      if (because === "failed") {
        setStatus(key, "failed");
        return;
      }
      activeKey.current = null;
      setPlayback(null);
    },
    [playFile, setStatus],
  );

  const queueRestOfLecture = useCallback(
    async (key: string, reference: AnswerReference) => {
      const lecture = await fetchLecture(reference.lectureId);
      if (activeKey.current !== key) return;
      const segments = lecture.ok ? lecture.data.segments : [];
      const start = playlistStartIndex(segments, reference);
      const firstUnplayed = start !== -1 && segments[start]?.id === reference.segmentId ? start + 1 : start;
      upNext.current = start === -1 ? [] : segments.slice(firstUnplayed).map((segment) => segment.audioUrl);

      const stalledBecause = stalled.current;
      stalled.current = null;
      if (stalledBecause) advance(key, stalledBecause);
    },
    [advance],
  );

  const toggle = useCallback(
    (key: string, reference: AnswerReference) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (activeKey.current === key && playback?.status === "playing") {
        audio.pause();
        return;
      }
      if (activeKey.current === key && playback?.status === "paused") {
        audio.play().catch(() => setStatus(key, "failed"));
        return;
      }

      activeKey.current = key;
      upNext.current = null;
      stalled.current = null;
      setPlayback({ key, status: "loading" });
      playFile(key, reference.audioUrl);
      void queueRestOfLecture(key, reference);
    },
    [playback, playFile, queueRestOfLecture, setStatus],
  );

  const pause = useCallback(() => {
    switchingFile.current = false;
    audioRef.current?.pause();
    const key = activeKey.current;
    if (key && (playback?.status === "loading" || playback?.status === "playing")) setStatus(key, "paused");
  }, [playback, setStatus]);

  const audioEvents = {
    onPlaying: () => {
      switchingFile.current = false;
      if (activeKey.current) setStatus(activeKey.current, "playing");
    },
    onPause: () => {
      const audio = audioRef.current;
      if (switchingFile.current || !activeKey.current || !audio || audio.ended) return;
      setStatus(activeKey.current, "paused");
    },
    onEnded: () => {
      if (activeKey.current) advance(activeKey.current, "ended");
    },
    onError: () => {
      switchingFile.current = false;
      if (activeKey.current) advance(activeKey.current, "failed");
    },
  };

  return { audioRef, audioEvents, playback, toggle, pause };
}
