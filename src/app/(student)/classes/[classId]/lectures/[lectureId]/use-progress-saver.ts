import { useEffect, useRef, useState, type RefObject } from "react";
import { z } from "zod";
import { callApi, jsonPost } from "@/app/call-api";
import { PROGRESS_SAVE_MS } from "@/contracts/enums";
import type { SaveProgressRequest } from "@/contracts/student";
import type { LecturePlayer, PositionStore } from "./player-types";

const NoContent = z.null();

/** Saves the student's place: on a timer while playing, and by beacon on pause, when the page is hidden or left, and when the lecture closes. */
export function useProgressSaver({ lectureId, player }: { lectureId: string; player: LecturePlayer }) {
  const { position } = player;
  const { playing } = player.state;
  const [openedAtMs] = useState(() => Math.round(position.getPositionMs()));
  const lastSavedMs = useRef(openedAtMs);
  const requestInFlight = useRef(false);

  useEffect(() => {
    const beacon = () => sendUnsavedByBeacon(lectureId, position, lastSavedMs);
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
      const body = unsavedBody(position, lastSavedMs);
      if (!body || requestInFlight.current) return;
      requestInFlight.current = true;
      void callApi(progressUrl(lectureId), jsonPost(body), NoContent).then((result) => {
        requestInFlight.current = false;
        if (result.ok) lastSavedMs.current = body.positionMs;
      });
    }, PROGRESS_SAVE_MS);
    return () => {
      window.clearInterval(timer);
      sendUnsavedByBeacon(lectureId, position, lastSavedMs);
    };
  }, [lectureId, playing, position]);
}

function progressUrl(lectureId: string): string {
  return `/api/lectures/${lectureId}/progress`;
}

function unsavedBody(position: PositionStore, lastSavedMs: RefObject<number>): SaveProgressRequest | null {
  const positionMs = Math.round(position.getPositionMs());
  return positionMs === lastSavedMs.current ? null : { positionMs };
}

function sendUnsavedByBeacon(lectureId: string, position: PositionStore, lastSavedMs: RefObject<number>) {
  const body = unsavedBody(position, lastSavedMs);
  if (body && navigator.sendBeacon(progressUrl(lectureId), JSON.stringify(body))) lastSavedMs.current = body.positionMs;
}
