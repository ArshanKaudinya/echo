import type { Catalog } from "../catalog";

type SpokenTime = { minutes: number; seconds: number };

function spokenEn({ minutes, seconds }: SpokenTime): string {
  if (minutes === 0) return `${seconds} s`;
  return seconds === 0 ? `${minutes} min` : `${minutes} min ${seconds} s`;
}

function spokenHi({ minutes, seconds }: SpokenTime): string {
  if (minutes === 0) return `${seconds} सेकंड`;
  return seconds === 0 ? `${minutes} मिनट` : `${minutes} मिनट ${seconds} सेकंड`;
}

const en = {
  play: "Play",
  pause: "Pause",
  back10: "−10s",
  back10Label: "Back 10 seconds",
  speed: (speed: number) => `${speed}×`,
  speedLabel: (speed: number) => `Playback speed ${speed}×`,
  spaceHint: "Space to pause",
  seekLabel: "Seek",
  seekValueText: (position: SpokenTime, duration: SpokenTime) => `${spokenEn(position)} of ${spokenEn(duration)}`,
};

export const playerMessages: Catalog<typeof en> = {
  en,
  hi: {
    play: "चलाएँ",
    pause: "रोकें",
    back10: "−10s",
    back10Label: "10 सेकंड पीछे",
    speed: (speed: number) => `${speed}×`,
    speedLabel: (speed: number) => `चलाने की रफ़्तार ${speed}×`,
    spaceHint: "रोकने के लिए स्पेस",
    seekLabel: "लेक्चर में आगे-पीछे जाएँ",
    seekValueText: (position: SpokenTime, duration: SpokenTime) => `${spokenHi(duration)} में से ${spokenHi(position)}`,
  },
};
