/** The lecture player's surface. The transcript, ask bar, doubt card and player bar are built against this. */
export type PlaybackSpeed = 1 | 1.5 | 2;

export type PlayerState = {
  positionMs: number;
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
