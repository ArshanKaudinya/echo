import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startChunkedRecorder, type RecordedChunk } from "./chunked-recorder";

const CHUNK_MS = 30_000;

/** Each recorder hands over `bytesPerChunk[n]` bytes when the n-th one stops; `failFrom` makes the n-th construction throw. */
function fakeMediaRecorder({ bytesPerChunk, failFrom = Infinity }: { bytesPerChunk: number[]; failFrom?: number }) {
  const instances: FakeMediaRecorder[] = [];

  class FakeMediaRecorder {
    state: RecordingState = "inactive";
    mimeType = "audio/webm";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private readonly bytes: number;

    constructor() {
      if (instances.length >= failFrom) throw new DOMException("The stream has no live tracks.", "NotSupportedError");
      this.bytes = bytesPerChunk[instances.length] ?? 0;
      instances.push(this);
    }

    start() {
      this.state = "recording";
    }

    stop() {
      this.state = "inactive";
      this.ondataavailable?.({ data: new Blob([new Uint8Array(this.bytes)]) });
      this.onstop?.();
    }
  }

  vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
  return instances;
}

function fakeMicrophone() {
  const track = new EventTarget();
  const stream = { getAudioTracks: () => [track] } as unknown as MediaStream;
  return { stream, endTrack: () => track.dispatchEvent(new Event("ended")) };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("startChunkedRecorder", () => {
  it("gives an empty chunk a position of its own, so it counts as recorded but is never sent", async () => {
    fakeMediaRecorder({ bytesPerChunk: [4, 0, 4] });
    const { stream } = fakeMicrophone();
    const chunks: RecordedChunk[] = [];
    const recorder = startChunkedRecorder({
      stream,
      mimeType: "audio/webm",
      chunkMs: CHUNK_MS,
      onChunk: (chunk) => chunks.push(chunk),
      onInterrupted: vi.fn(),
    });

    await vi.advanceTimersByTimeAsync(2 * CHUNK_MS);
    await recorder.stop();

    expect(chunks.map((chunk) => chunk.position)).toEqual([0, 2]);
    expect(recorder.recordedParts()).toBe(3);
  });

  it("reports a microphone that ends once, and nothing after Stop", async () => {
    fakeMediaRecorder({ bytesPerChunk: [4] });
    const { stream, endTrack } = fakeMicrophone();
    const onInterrupted = vi.fn();
    const recorder = startChunkedRecorder({ stream, mimeType: "audio/webm", chunkMs: CHUNK_MS, onChunk: vi.fn(), onInterrupted });

    endTrack();
    endTrack();
    await recorder.stop();
    endTrack();

    expect(onInterrupted).toHaveBeenCalledExactlyOnceWith("microphone_ended");
  });

  it("reports a recorder that can't start the next chunk, and still hands over the chunk before it", async () => {
    fakeMediaRecorder({ bytesPerChunk: [4], failFrom: 1 });
    const { stream } = fakeMicrophone();
    const chunks: RecordedChunk[] = [];
    const onInterrupted = vi.fn();
    const recorder = startChunkedRecorder({
      stream,
      mimeType: "audio/webm",
      chunkMs: CHUNK_MS,
      onChunk: (chunk) => chunks.push(chunk),
      onInterrupted,
    });

    await vi.advanceTimersByTimeAsync(CHUNK_MS);
    await recorder.stop();

    expect(onInterrupted).toHaveBeenCalledExactlyOnceWith("recorder_failed");
    expect(chunks.map((chunk) => chunk.position)).toEqual([0]);
    expect(recorder.recordedParts()).toBe(1);
  });

  it("reports a recorder that fails while recording", () => {
    const instances = fakeMediaRecorder({ bytesPerChunk: [4] });
    const { stream } = fakeMicrophone();
    const onInterrupted = vi.fn();
    startChunkedRecorder({ stream, mimeType: "audio/webm", chunkMs: CHUNK_MS, onChunk: vi.fn(), onInterrupted });

    instances[0]!.onerror?.();

    expect(onInterrupted).toHaveBeenCalledExactlyOnceWith("recorder_failed");
  });
});
