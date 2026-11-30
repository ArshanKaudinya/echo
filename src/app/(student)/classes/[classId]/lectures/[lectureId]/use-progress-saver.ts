import { useEffect, useRef, useState, type RefObject } from "react";
import { z } from "zod";
import { callApi, jsonPost } from "@/app/call-api";
import { PROGRESS_SAVE_MS } from "@/contracts/enums";
import { SaveProgressRequest } from "@/contracts/student";
import { heardBetween, type PlaybackSample } from "./listened-time";
import type { LecturePlayer, PositionStore } from "./player-types";

const NoContent = z.null();
const MAX_LISTENED_DELTA_MS = SaveProgressRequest.shape.listenedDeltaMs.unwrap().maxValue ?? Number.POSITIVE_INFINITY;

/** `unsentListenedMs`: playback heard that no save has carried to the server yet. */
type SaverState = { savedPositionMs: number; unsentListenedMs: number };

/**
 * Saves where to resume and how much was heard: on a timer while playing, and by beacon on pause, when the page is
 * hidden or left, and when the lecture closes. Only uninterrupted playback counts as heard; a seek, a pause or a jump
 * adds nothing.
 */
export function useProgressSaver({ lectureId, player }: { lectureId: string; player: LecturePlayer }) {
  const { position } = player;
  const { playing, audio, speed } = player.state;
  const [openedAtMs] = useState(() => Math.round(position.getPositionMs()));
  const saver = useRef<SaverState>({ savedPositionMs: openedAtMs, unsentListenedMs: 0 });
  const requestInFlight = useRef(false);

  const audible = playing && audio === "ready";
  useEffect(() => {
    if (!audible) return;
    let last = sample(position);
    return position.subscribe((change) => {
      const next = sample(position);
      if (change === "playback") saver.current.unsentListenedMs += heardBetween(last, next, speed);
      last = next;
    });
  }, [audible, position, speed]);

  useEffect(() => {
    const beacon = () => sendUnsavedByBeacon(lectureId, position, saver);
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") beacon();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", beacon);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", beacon);
      beacon();
    };
  }, [lectureId, position]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (requestInFlight.current) return;
      const body = takeUnsaved(position, saver);
      if (!body) return;
      requestInFlight.current = true;
      void callApi(progressUrl(lectureId), jsonPost(body), NoContent).then((result) => {
        requestInFlight.current = false;
        if (result.ok) saver.current.savedPositionMs = body.positionMs;
        else saver.current.unsentListenedMs += body.listenedDeltaMs;
      });
    }, PROGRESS_SAVE_MS);
    return () => {
      window.clearInterval(timer);
      sendUnsavedByBeacon(lectureId, position, saver);
    };
  }, [lectureId, playing, position]);
}

function sample(position: PositionStore): PlaybackSample {
  return { positionMs: position.getPositionMs(), atMs: performance.now() };
}

function progressUrl(lectureId: string): string {
  return `/api/lectures/${lectureId}/progress`;
}

/** What to save, if the place moved or something was heard; what it carries no longer counts as unsent. */
function takeUnsaved(position: PositionStore, saver: RefObject<SaverState>): SaveProgressRequest | null {
  const positionMs = Math.round(position.getPositionMs());
  const listenedDeltaMs = Math.min(Math.floor(saver.current.unsentListenedMs), MAX_LISTENED_DELTA_MS);
  if (positionMs === saver.current.savedPositionMs && listenedDeltaMs === 0) return null;
  saver.current.unsentListenedMs -= listenedDeltaMs;
  return { positionMs, listenedDeltaMs };
}

function sendUnsavedByBeacon(lectureId: string, position: PositionStore, saver: RefObject<SaverState>) {
  const body = takeUnsaved(position, saver);
  if (!body) return;
  if (navigator.sendBeacon(progressUrl(lectureId), JSON.stringify(body))) saver.current.savedPositionMs = body.positionMs;
  else saver.current.unsentListenedMs += body.listenedDeltaMs;
}
