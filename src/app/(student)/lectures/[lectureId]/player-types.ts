/** The lecture player's surface. The transcript, ask bar, doubt card and player bar are built against this. */
export type PlaybackSpeed = 1 | 1.5 | 2;

/**
 * The playback position changes several times a second, so it is a store, not React state: the transcript subscribes
 * and moves its highlight through a ref; components that show the time read it with `useSyncExternalStore`.
 */
export type PositionStore = {
  getPositionMs: () => number;
  subscribe: (onChange: () => void) => () => void;
};

export type PlayerState = {
  durationMs: number;
  playing: boolean;
  speed: PlaybackSpeed;
};

export type PlayerControls = {
  /** Moves to a point on the lecture's timeline, clamped to it; keeps playing or paused as it was. */
  seek: (positionMs: number) => void;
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
