import { levelOf } from "@/app/_shared/audio-capture";

const SAMPLE_INTERVAL_MS = 100;

/** Reports the microphone's loudness about ten times a second. Returns a function that stops it. */
export function startLevelMeter(audioContext: AudioContext, stream: MediaStream, onLevel: (level: number) => void) {
  const source = audioContext.createMediaStreamSource(stream);
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  void audioContext.resume();

  const samples = new Uint8Array(analyser.fftSize);
  const interval = setInterval(() => {
    analyser.getByteTimeDomainData(samples);
    onLevel(levelOf(samples));
  }, SAMPLE_INTERVAL_MS);

  return () => {
    clearInterval(interval);
    source.disconnect();
  };
}
