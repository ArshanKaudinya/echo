// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Lecture } from "@/contracts/lectures";
import { useRecordingSession } from "./use-recording-session";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const CLASS_ID = "22222222-2222-4222-8222-222222222222";

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((settle) => (resolve = settle));
  return { promise, resolve };
}

function fakeMicrophone() {
  const tracks = [
    { stop: vi.fn(), addEventListener: vi.fn() },
    { stop: vi.fn(), addEventListener: vi.fn() },
  ];
  const stream = { getTracks: () => tracks, getAudioTracks: () => tracks } as unknown as MediaStream;
  return { stream, tracks };
}

let audioContexts: { close: ReturnType<typeof vi.fn> }[];
let mediaRecorder: ReturnType<typeof vi.fn>;

beforeEach(() => {
  audioContexts = [];
  vi.stubGlobal(
    "AudioContext",
    vi.fn(function FakeAudioContext() {
      const context = { close: vi.fn(async () => {}) };
      audioContexts.push(context);
      return context;
    }),
  );
  mediaRecorder = Object.assign(vi.fn(), { isTypeSupported: () => true });
  vi.stubGlobal("MediaRecorder", mediaRecorder);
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
    expect(mediaRecorder).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("releases the microphone and ends the lecture as a draft when the lecture is created after the teacher left", async () => {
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
    const { stream, tracks } = fakeMicrophone();
    grantMicrophoneWhen(Promise.resolve(stream));
    const lectureCreated = deferred<Response>();
    const fetchSpy = vi.fn((url: string) =>
      url === `/api/classes/${CLASS_ID}/lectures`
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
    expect(mediaRecorder).not.toHaveBeenCalled();
    expect(fetchSpy.mock.calls.map(([url]) => url)).toEqual([
      `/api/classes/${CLASS_ID}/lectures`,
      `/api/lectures/${lecture.id}/end`,
    ]);
  });
});
