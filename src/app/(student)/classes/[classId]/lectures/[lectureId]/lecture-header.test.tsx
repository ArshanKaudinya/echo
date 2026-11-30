// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { StudentLectureSummary } from "@/contracts/student";
import { InAppHistoryProvider } from "@/app/(student)/in-app-history";
import { I18nProvider } from "@/i18n/i18n-provider";
import { LectureHeader } from "./lecture-header";

const CLASS_ID = "5b0e7c1e-0000-4a5b-9c3d-0000000000a1";
const LECTURE_PATH = `/classes/${CLASS_ID}/lectures/l1`;

const navigation = vi.hoisted(() => ({ pathname: "", back: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useParams: () => ({ classId: "5b0e7c1e-0000-4a5b-9c3d-0000000000a1" }),
  useRouter: () => ({ back: navigation.back, push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  navigation.back.mockReset();
});

const lecture: StudentLectureSummary = {
  id: "l1",
  classId: CLASS_ID,
  title: "Nutrition in Plants",
  className: "Class 7-B",
  subject: "Science",
  teacherName: "Ms. Verma",
  publishedAt: "2026-11-27T04:00:00.000Z",
  durationMs: 2_520_000,
  positionMs: null,
  listenedMs: 0,
};

describe("LectureHeader", () => {
  it("links back to the class, replacing a lecture opened directly", () => {
    navigation.pathname = LECTURE_PATH;

    render(
      <InAppHistoryProvider>
        <LectureHeader lecture={lecture} />
      </InAppHistoryProvider>,
    );

    expect(screen.getByRole("link", { name: "Back" }).getAttribute("href")).toBe(`/classes/${CLASS_ID}`);
    expect(screen.getByRole("heading", { level: 1, name: "Nutrition in Plants" })).toBeDefined();
  });

  it("shows the teacher, date and length in English", () => {
    navigation.pathname = LECTURE_PATH;

    render(
      <I18nProvider language="en">
        <InAppHistoryProvider>
          <LectureHeader lecture={lecture} />
        </InAppHistoryProvider>
      </I18nProvider>,
    );

    expect(screen.getByText("Ms. Verma · 27 Nov · 42 min")).toBeDefined();
  });

  it("shows the teacher, date and length in Hindi", () => {
    navigation.pathname = LECTURE_PATH;

    render(
      <I18nProvider language="hi">
        <InAppHistoryProvider>
          <LectureHeader lecture={lecture} />
        </InAppHistoryProvider>
      </I18nProvider>,
    );

    expect(screen.getByText("Ms. Verma · 27 नव॰ · 42 मिनट")).toBeDefined();
  });

  it("goes back in history when the student came from another Echo page", async () => {
    const user = userEvent.setup();
    navigation.pathname = `/classes/${CLASS_ID}`;
    const { rerender } = render(
      <InAppHistoryProvider>
        <p>List</p>
      </InAppHistoryProvider>,
    );

    navigation.pathname = LECTURE_PATH;
    rerender(
      <InAppHistoryProvider>
        <LectureHeader lecture={lecture} />
      </InAppHistoryProvider>,
    );
    await user.click(screen.getByRole("link", { name: "Back" }));

    expect(navigation.back).toHaveBeenCalledOnce();
  });
});
