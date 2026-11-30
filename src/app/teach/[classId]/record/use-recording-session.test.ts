// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Lecture } from "@/contracts/lectures";
import type { LectureCoverage } from "@/contracts/teacher";
import { useRecordingSession } from "./use-recording-session";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const CLASS_ID = "22222222-2222-4222-8222-222222222222";

const lecture: Lecture = {
  id: "11111111-1111-4111-8111-111111111111",
  classId: CLASS_ID,
  topic: "Nutrition in plants",
  status: "recording",
  startedAt: "2026-11-29T04:30:00.000Z",
  endedAt: null,
  publishedAt: null,
  glossaryBuiltAt: null,
  segmentCount: 0,
};

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((settle) => (resolve = settle));
  return { promise, resolve };
}

/** Tracks that can end like a real microphone taken by another app. */
function fakeMicrophone() {
  const tracks = [Object.assign(new EventTarget(), { stop: vi.fn() }), Object.assign(new EventTarget(), { stop: vi.fn() })];
  const stream = { getTracks: () => tracks, getAudioTracks: () => tracks } as unknown as MediaStream;
  return { stream, tracks, endMicrophone: () => tracks[0]!.dispatchEvent(new Event("ended")) };
}

/** A MediaRecorder that hands over four bytes each time it stops. */
class FakeMediaRecorder {
  static isTypeSupported = () => true;
  state: RecordingState = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  start() {
    this.state = "recording";
  }

  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "audio/webm" }) });
    this.onstop?.();
  }
}

let audioContexts: { close: ReturnType<typeof vi.fn> }[];

beforeEach(() => {
  audioContexts = [];
  vi.stubGlobal(
    "AudioContext",
    vi.fn(function FakeAudioContext() {
      const context = {
        close: vi.fn(async () => {}),
        resume: vi.fn(async () => {}),
        createMediaStreamSource: () => ({ connect: vi.fn(), disconnect: vi.fn() }),
        createAnalyser: () => ({ fftSize: 512, getByteTimeDomainData: vi.fn() }),
      };
      audioContexts.push(context);
      return context;
    }),
  );
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

function grantMicrophoneWhen(permission: Promise<MediaStream>) {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn(() => permission) },
  });
}

describe("useRecordingSession when the teacher leaves while recording is starting", () => {
  beforeEach(() => {
    vi.stubGlobal("MediaRecorder", Object.assign(vi.fn(), { isTypeSupported: () => true }));
  });

  it("releases the microphone that is granted after the teacher left, and never creates a lecture", async () => {
    const permission = deferred<MediaStream>();
    const { stream, tracks } = fakeMicrophone();
    grantMicrophoneWhen(permission.promise);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { result, unmount } = renderHook(() => useRecordingSession(CLASS_ID));

    let starting: Promise<void> = Promise.resolve();
    act(() => {
      starting = result.current.start("Nutrition in plants");
    });
    unmount();
    permission.resolve(stream);
    await starting;

    expect(tracks.every((track) => track.stop.mock.calls.length > 0)).toBe(true);
    expect(audioContexts.map((context) => context.close.mock.calls.length)).toEqual([1]);
    expect(MediaRecorder).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("releases the microphone and ends the lecture as a draft with no parts when it is created after the teacher left", async () => {
    const { stream, tracks } = fakeMicrophone();
    grantMicrophoneWhen(Promise.resolve(stream));
    const lectureCreated = deferred<Response>();
    const fetchSpy = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((url) =>
      url ===`/api/classes/${CLASS_ID}/lectures`
        ? lectureCreated.promise
        : Promise.resolve(Response.json({ lecture: { ...lecture, status: "draft" } })),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const { result, unmount } = renderHook(() => useRecordingSession(CLASS_ID));

    let starting: Promise<void> = Promise.resolve();
    act(() => {
      starting = result.current.start("Nutrition in plants");
    });
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    unmount();
    lectureCreated.resolve(Response.json({ lecture }));
    await starting;

    expect(tracks.every((track) => track.stop.mock.calls.length > 0)).toBe(true);
    expect(audioContexts.map((context) => context.close.mock.calls.length)).toEqual([1]);
    expect(MediaRecorder).not.toHaveBeenCalled();
    expect(fetchSpy.mock.calls.map(([url]) => url)).toEqual([
      `/api/classes/${CLASS_ID}/lectures`,
      `/api/lectures/${lecture.id}/end`,
    ]);
    expect(fetchSpy.mock.calls[1]?.[1]?.body).toBe(JSON.stringify({ recordedParts: 0 }));
  });
});

describe("useRecordingSession when the microphone stops mid-class", () => {
  it("stops by itself, sends what was recorded, seals every part and opens review with the server's coverage", async () => {
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    const { stream, tracks, endMicrophone } = fakeMicrophone();
    grantMicrophoneWhen(Promise.resolve(stream));
    const coverage: LectureCoverage = {
      expectedParts: 1,
      receivedParts: 1,
      captionedParts: 1,
      silentParts: 0,
      failedParts: 0,
      missingPositions: [],
    };
    const fetchSpy = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async (url) => {
      if (url === `/api/classes/${CLASS_ID}/lectures`) return Response.json({ lecture }, { status: 201 });
      if (url === `/api/lectures/${lecture.id}/segments`) {
        const segment = {
          id: "33333333-3333-4333-8333-333333333333",
          lectureId: lecture.id,
          position: 0,
          startMs: 0,
          endMs: 4_000,
          text: "Plants make food.",
          transcription: "transcribed",
          audioUrl: `/api/audio/lectures/${lecture.id}/0000.webm`,
        };
        return Response.json({ segment, transcription: "transcribed", lines: [] });
      }
      return Response.json({ lecture: { ...lecture, status: "draft" }, coverage });
    });
    vi.stubGlobal("fetch", fetchSpy);
    const { result } = renderHook(() => useRecordingSession(CLASS_ID));

    await act(() => result.current.start("Nutrition in plants"));
    expect(result.current.state.phase).toBe("recording");
    act(() => {
      endMicrophone();
    });
    await vi.waitFor(() => expect(result.current.state.phase).toBe("review"));

    expect(result.current.state).toMatchObject({ phase: "review", interruption: "microphone_ended", coverage });
    expect(tracks.every((track) => track.stop.mock.calls.length > 0)).toBe(true);
    const ended = fetchSpy.mock.calls.find(([url]) => url === `/api/lectures/${lecture.id}/end`);
    expect(ended?.[1]?.body).toBe(JSON.stringify({ recordedParts: 1 }));
    expect(fetchSpy.mock.calls.map(([url]) => url)).toEqual([
      `/api/classes/${CLASS_ID}/lectures`,
      `/api/lectures/${lecture.id}/segments`,
      `/api/lectures/${lecture.id}/end`,
    ]);
  });
});
