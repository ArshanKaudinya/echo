/** A `Server-Timing` header value, e.g. "stt;dur=812, total;dur=840", so latency shows in the browser's dev tools. */
export function formatServerTiming(durationsMs: Readonly<Record<string, number>>): string {
  return Object.entries(durationsMs)
    .map(([name, ms]) => `${name};dur=${Math.round(ms)}`)
    .join(", ");
}
