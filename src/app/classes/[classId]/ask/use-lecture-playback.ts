import { useCallback, useRef, useState } from "react";
import type { AnswerReference } from "@/contracts/questions";
import { fetchLecture } from "./api-client";
import { playlistStartIndex } from "./playlist";

export type PlaybackStatus = "loading" | "playing" | "paused" | "failed";

/** Plays a lecture's segment files in order from a reference, through one audio element. */
export function useLecturePlayback() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const queue = useRef<string[]>([]);
  const activeKey = useRef<string | null>(null);
  const [playback, setPlayback] = useState<{ key: string; status: PlaybackStatus } | null>(null);

  const setStatus = useCallback((key: string, status: PlaybackStatus) => {
    if (activeKey.current === key) setPlayback({ key, status });
  }, []);

  const playFrom = useCallback(
    async (key: string, url: string) => {
      const audio = audioRef.current;
      if (!audio) return;
      audio.src = url;
      try {
        await audio.play();
      } catch {
        setStatus(key, "failed");
      }
    },
    [setStatus],
  );

  const toggle = useCallback(
    async (key: string, reference: AnswerReference) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (activeKey.current === key && playback?.status === "playing") {
        audio.pause();
        return;
      }
      if (activeKey.current === key && playback?.status === "paused") {
        await audio.play().catch(() => setStatus(key, "failed"));
        return;
      }

      audio.pause();
      activeKey.current = key;
      setPlayback({ key, status: "loading" });
      const lecture = await fetchLecture(reference.lectureId);
      if (activeKey.current !== key) return;
      const start = lecture.ok ? playlistStartIndex(lecture.data.segments, reference) : -1;
      if (!lecture.ok || start === -1) {
        setStatus(key, "failed");
        return;
      }
      const [first, ...rest] = lecture.data.segments.slice(start).map((segment) => segment.audioUrl);
      queue.current = rest;
      await playFrom(key, first!);
    },
    [playback, playFrom, setStatus],
  );

  const pause = useCallback(() => audioRef.current?.pause(), []);

  const audioEvents = {
    onPlaying: () => {
      if (activeKey.current) setStatus(activeKey.current, "playing");
    },
    onPause: () => {
      const audio = audioRef.current;
      if (activeKey.current && audio && !audio.ended) setStatus(activeKey.current, "paused");
    },
    onEnded: () => {
      const key = activeKey.current;
      const next = queue.current.shift();
      if (!key) return;
      if (next) {
        void playFrom(key, next);
        return;
      }
      activeKey.current = null;
      setPlayback(null);
    },
    onError: () => {
      if (activeKey.current) setStatus(activeKey.current, "failed");
    },
  };

  return { audioRef, audioEvents, playback, toggle, pause };
}
