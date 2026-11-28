/** Whole minutes and seconds, floored, for spoken times such as "1 min 20 s". */
export function toMinutesSeconds(ms: number): { minutes: number; seconds: number } {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  return { minutes: Math.floor(totalSeconds / 60), seconds: totalSeconds % 60 };
}
