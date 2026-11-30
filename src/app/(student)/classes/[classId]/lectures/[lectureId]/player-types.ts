/** The lecture player's surface. The transcript, ask bar, doubt card and player bar are built against this. */
export type PlaybackSpeed = 1 | 1.5 | 2;

/**
 * The playback position changes several times a second, so it is a store, not React state: the transcript subscribes
 * and moves its highlight through a ref; components that show the time read it with `useSyncExternalStore`.
 */
export type PositionStore = {
  getPositionMs: () => number;
  subscribe: (onChange: (change: PositionChange) => void) => () => void;
};

/** `playback`: the audio played on to here. `jump`: the playhead was moved (a seek, a clip, a restart). */
export type PositionChange = "playback" | "jump";

/** `buffering`: the student wants to play but the audio is waiting for data. `failed`: the recording couldn't load; `play` retries it. */
export type AudioStatus = "ready" | "buffering" | "failed";

export type PlayerState = {
  durationMs: number;
  /** Whether the student wants the lecture playing, which stays true while it buffers. */
  playing: boolean;
  audio: AudioStatus;
  speed: PlaybackSpeed;
  /** A clip from `playRange` is playing or has stopped at its end; `keepListening` plays on past it. */
  inClip: boolean;
};

export type PlayerControls = {
  /** Moves to a point on the lecture's timeline, clamped to it; keeps playing or paused as it was. */
  seek: (positionMs: number) => void;
  /** Plays from `startMs` and stops at `endMs`. */
  playRange: (startMs: number, endMs: number) => void;
  /** Leaves the clip and plays on from where it is. */
  keepListening: () => void;
  /** Also reloads the current chunk after a failure, from the same position. */
  play: () => void;
  pause: () => void;
  toggle: () => void;
  /** Back ten seconds. */
  skipBack: () => void;
  /** 1× → 1.5× → 2× → 1×. */
  cycleSpeed: () => void;
};

export type LecturePlayer = {
  state: PlayerState;
  position: PositionStore;
  controls: PlayerControls;
};
