// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MyQuestion, StudentLectureView } from "@/contracts/student";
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

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:chunk");
  URL.revokeObjectURL = vi.fn();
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
  localStorage.clear();
});

const chlorophyllLine = { id: "5b0e7c1e-2222-4a5b-9c3d-000000000002", startMs: 0, text: "Chlorophyll traps sunlight." };

const answeredQuestion: MyQuestion = {
  id: "5b0e7c1e-4444-4a5b-9c3d-000000000001",
  lectureId: LECTURE_ID,
  followUpOf: null,
  text: "Why are leaves green?",
  contextLine: chlorophyllLine,
  citedLine: chlorophyllLine,
  answer: "Chlorophyll reflects green light.",
  abstainReason: null,
  status: "answered",
  sharedWithClass: false,
  teacherReply: null,
  createdAt: "2026-11-28T11:00:00.000Z",
};

const practice = { revision: 1, question: "Why do desert plants have small leaves?", myAttempt: null, answer: null };

function renderScreen(view: StudentLectureView, { initialDoubtId = null }: { initialDoubtId?: string | null } = {}) {
  return render(
    <ToastProvider>
      <LectureScreen
        view={view}
        lectures={[view.lecture]}
        textSize="M"
        answerLanguage="en"
        initialPositionMs={0}
        initialFocusedLineId={null}
        initialDoubtId={initialDoubtId}
      />
    </ToastProvider>,
  );
}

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

  it("hears the answer's line with the sheet out of the way, then goes back to the same answer", async () => {
    const user = userEvent.setup();
    renderScreen({ ...photosynthesis, myQuestions: [answeredQuestion] }, { initialDoubtId: answeredQuestion.id });
    const sheet = () => screen.getByRole("dialog", { name: "Why are leaves green?" });
    expect(document.activeElement).toBe(within(sheet()).getByRole("heading", { name: "Why are leaves green?" }));

    await user.click(within(sheet()).getByRole("button", { name: /Hear it from class/ }));

    expect(screen.queryByRole("dialog", { name: "Why are leaves green?" })).toBeNull();
    expect(screen.getByRole("button", { name: "Keep listening" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back to answer" }));

    expect(document.activeElement).toBe(within(sheet()).getByRole("heading", { name: "Why are leaves green?" }));
  });

  it("forgets the answer once its sheet is closed, so nothing offers to go back to it", async () => {
    const user = userEvent.setup();
    renderScreen({ ...photosynthesis, myQuestions: [answeredQuestion] }, { initialDoubtId: answeredQuestion.id });

    const sheet = () => screen.getByRole("dialog", { name: "Why are leaves green?" });
    await user.click(within(sheet()).getByRole("button", { name: /Hear it from class/ }));
    await user.click(screen.getByRole("button", { name: "Back to answer" }));
    await user.click(within(sheet()).getByRole("button", { name: "Close" }));

    expect(screen.queryByRole("button", { name: "Back to answer" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Why are leaves green?" })).toBeNull();
  });

  it("puts the first-open hint above the first line and drops it at the first line tap", async () => {
    const user = userEvent.setup();
    renderScreen(photosynthesis);
    expect(screen.getByText("Tap a sentence to replay it or ask")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Chlorophyll traps sunlight." }));

    expect(screen.queryByText("Tap a sentence to replay it or ask")).toBeNull();
  });

  it("plays a key moment from the Start here strip as a clip", async () => {
    const user = userEvent.setup();
    renderScreen({
      ...photosynthesis,
      keyMoments: [{ id: "5b0e7c1e-3333-4a5b-9c3d-000000000001", atMs: 0, title: "Why leaves are green" }],
    });

    await user.click(screen.getByRole("button", { name: "Play “Why leaves are green” from 0:00" }));

    expect(screen.getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Keep listening" })).toBeTruthy();
  });

  it("shows the practice question once, under the transcript on a phone", () => {
    renderScreen({ ...photosynthesis, practice });

    expect(screen.getAllByRole("region", { name: "Try a new example" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Try this yourself" })).toBeTruthy();
  });

  it("keeps practice on a phone when the lecture has no lines", async () => {
    const user = userEvent.setup();
    HTMLElement.prototype.scrollIntoView = vi.fn();
    renderScreen({ ...photosynthesis, lines: [], practice });

    await user.click(screen.getByRole("button", { name: "Try this yourself" }));

    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Try a new example" }));
  });
});
