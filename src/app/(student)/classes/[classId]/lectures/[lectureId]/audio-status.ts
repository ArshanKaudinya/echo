import type { AudioStatus } from "./player-types";

/** What the player learnt from the audio element or from its own chunk downloads. */
export type AudioEvent = "waiting" | "flowing" | "failed" | "paused";

/** Buffering only means something while the student wants to hear the lecture; a failure stays until audio flows again. */
export function nextAudioStatus(current: AudioStatus, event: AudioEvent, intendsToPlay: boolean): AudioStatus {
  switch (event) {
    case "waiting":
      return intendsToPlay ? "buffering" : current;
    case "flowing":
      return "ready";
    case "failed":
      return "failed";
    case "paused":
      return current === "buffering" ? "ready" : current;
  }
}
