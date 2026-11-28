/** Index of the last line that has started by `positionMs`, or null before the first line. `lineStarts` is ascending. */
export function activeLineIndex(lineStarts: readonly number[], positionMs: number): number | null {
  let low = 0;
  let high = lineStarts.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if ((lineStarts[middle] ?? Infinity) <= positionMs) low = middle + 1;
    else high = middle;
  }
  return low === 0 ? null : low - 1;
}
