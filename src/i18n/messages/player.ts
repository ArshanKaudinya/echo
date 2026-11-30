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
  spaceToPlay: "Space to play",
  spaceToPause: "Space to pause",
  loadFailed: "Couldn't load the recording. Check your connection.",
  retryLoad: "Retry loading the recording",
  keepListening: "Keep listening",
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
    spaceToPlay: "चलाने के लिए स्पेस",
    spaceToPause: "रोकने के लिए स्पेस",
    loadFailed: "रिकॉर्डिंग लोड नहीं हो पाई। अपना इंटरनेट कनेक्शन देखें।",
    retryLoad: "रिकॉर्डिंग फिर से लोड करें",
    keepListening: "आगे सुनते रहें",
    seekLabel: "लेक्चर में आगे-पीछे जाएँ",
    seekValueText: (position: SpokenTime, duration: SpokenTime) => `${spokenHi(duration)} में से ${spokenHi(position)}`,
  },
};
