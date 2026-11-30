// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudentLectureView } from "@/contracts/student";
import { ToastProvider } from "@/components/ui/toast";
import { LectureScreen } from "./lecture-screen";

const press = vi.hoisted(() => vi.fn());

vi.mock("@/app/_shared/use-hold-to-talk", () => ({
  useHoldToTalk: () => ({ phase: "idle", press, release: vi.fn() }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), back: vi.fn(), push: vi.fn() }),
  useParams: () => ({ classId: "5b0e7c1e-0000-4a5b-9c3d-00000000000c" }),
}));
vi.mock("../../lecture-list", () => ({ LectureList: () => null }));

const LECTURE_ID = "5b0e7c1e-1111-4a5b-9c3d-000000000001";
const CLASS_ID = "5b0e7c1e-0000-4a5b-9c3d-00000000000c";

const photosynthesis: StudentLectureView = {
  lecture: {
    id: LECTURE_ID,
    classId: CLASS_ID,
    title: "Photosynthesis",
    className: "Class 7-B",
    subject: "Science",
    teacherName: "Ms. Verma",
    publishedAt: "2026-11-28T10:00:00.000Z",
    durationMs: 60_000,
    positionMs: null,
    listenedMs: 0,
  },
  lines: [{ id: "5b0e7c1e-2222-4a5b-9c3d-000000000002", startMs: 0, endMs: 4_000, text: "Chlorophyll traps sunlight." }],
  askCounts: {},
  audio: [
    { segmentId: "5b0e7c1e-aaaa-4a5b-9c3d-000000000001", startMs: 0, endMs: 60_000, audioUrl: "/api/audio/lectures/l/0.webm" },
  ],
  myQuestions: [],
  classDoubts: [],
  practice: null,
  keyMoments: [],
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(new Blob(["webm"]))));
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: vi.fn(() => true) });
  HTMLElement.prototype.scrollTo = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  press.mockReset();
  Reflect.deleteProperty(navigator, "sendBeacon");
});

describe("LectureScreen", () => {
  it("pauses the lecture when the student starts speaking a doubt", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <LectureScreen
          view={photosynthesis}
          lectures={[photosynthesis.lecture]}
          textSize="M"
          answerLanguage="en"
          initialPositionMs={0}
          initialFocusedLineId={null}
          initialDoubtId={null}
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();

    await user.click(screen.getAllByRole("button", { name: "Speak your doubt" })[0]!);

    expect(press).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });
});
