import { useEffect, useRef, useState, type RefObject } from "react";
import { z } from "zod";
import { callApi, jsonPost } from "@/app/call-api";
import { PROGRESS_SAVE_MS } from "@/contracts/enums";
import type { SaveProgressRequest } from "@/contracts/student";
import type { LecturePlayer, PositionStore } from "./player-types";

const NoContent = z.null();

/** `heardSince`: the lecture played audibly after the last save, so the place it reached was listened to. */
type SavedProgress = { positionMs: number; heardSince: boolean };

/**
 * Saves the student's place: on a timer while playing, and by beacon on pause, when the page is hidden or left, and when the lecture closes.
 * The saved place counts as "listened", so only a place reached by listening is saved; seeking alone never moves it.
 */
export function useProgressSaver({ lectureId, player }: { lectureId: string; player: LecturePlayer }) {
  const { position } = player;
  const { playing, audio } = player.state;
  const [openedAtMs] = useState(() => Math.round(position.getPositionMs()));
  const saved = useRef<SavedProgress>({ positionMs: openedAtMs, heardSince: false });
  const requestInFlight = useRef(false);

  const audible = playing && audio === "ready";
  useEffect(() => {
    if (!audible) return;
    return position.subscribe(() => {
      saved.current.heardSince = true;
    });
  }, [audible, position]);

  useEffect(() => {
    const beacon = () => sendUnsavedByBeacon(lectureId, position, saved);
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
      const body = takeUnsaved(position, saved);
      if (!body) return;
      requestInFlight.current = true;
      void callApi(progressUrl(lectureId), jsonPost(body), NoContent).then((result) => {
        requestInFlight.current = false;
        if (result.ok) saved.current.positionMs = body.positionMs;
        else saved.current.heardSince = true;
      });
    }, PROGRESS_SAVE_MS);
    return () => {
      window.clearInterval(timer);
      sendUnsavedByBeacon(lectureId, position, saved);
    };
  }, [lectureId, playing, position]);
}

function progressUrl(lectureId: string): string {
  return `/api/lectures/${lectureId}/progress`;
}

/** The place to save, if listening reached a new one; listening from here on counts towards the next save. */
function takeUnsaved(position: PositionStore, saved: RefObject<SavedProgress>): SaveProgressRequest | null {
  const positionMs = Math.round(position.getPositionMs());
  if (!saved.current.heardSince || positionMs === saved.current.positionMs) return null;
  saved.current.heardSince = false;
  return { positionMs, listenedDeltaMs: 0 };
}

function sendUnsavedByBeacon(lectureId: string, position: PositionStore, saved: RefObject<SavedProgress>) {
  const body = takeUnsaved(position, saved);
  if (!body) return;
  if (navigator.sendBeacon(progressUrl(lectureId), JSON.stringify(body))) saved.current.positionMs = body.positionMs;
  else saved.current.heardSince = true;
}
