// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StudentLectureSummary } from "@/contracts/student";
import { LectureList } from "./lecture-list";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-28T10:00:00.000Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function lecture(overrides: Partial<StudentLectureSummary> & Pick<StudentLectureSummary, "id" | "title">): StudentLectureSummary {
  return {
    classId: "class-1",
    className: "Class 7-B",
    subject: "Science",
    teacherName: "Ms. Verma",
    publishedAt: "2026-11-27T04:00:00.000Z",
    durationMs: 2_520_000,
    positionMs: null,
    ...overrides,
  };
}

describe("LectureList", () => {
  it("groups lectures by week and links each row to its lecture", () => {
    render(
      <LectureList
        lectures={[
          lecture({ id: "l1", title: "Nutrition in Plants", publishedAt: "2026-11-27T04:00:00.000Z" }),
          lecture({ id: "l2", title: "Fractions", subject: "Maths", publishedAt: "2026-11-18T04:00:00.000Z" }),
          lecture({ id: "l3", title: "Poems", subject: "English", publishedAt: "2026-10-01T04:00:00.000Z" }),
        ]}
        selectedId={null}
        showContinue={false}
      />,
    );

    const thisWeek = screen.getByText("This week").closest("section");
    const lastWeek = screen.getByText("Last week").closest("section");
    const earlier = screen.getByText("Earlier").closest("section");
    expect(within(thisWeek!).getByRole("link", { name: /Nutrition in Plants/ }).getAttribute("href")).toBe("/lectures/l1");
    expect(within(lastWeek!).getByRole("link", { name: /Fractions/ }).getAttribute("href")).toBe("/lectures/l2");
    expect(within(earlier!).getByRole("link", { name: /Poems/ }).getAttribute("href")).toBe("/lectures/l3");
  });

  it("labels the week groups without headings, so a lecture's own heading comes first beside the list", () => {
    render(
      <LectureList
        lectures={[lecture({ id: "l1", title: "Nutrition in Plants", publishedAt: "2026-11-27T04:00:00.000Z" })]}
        selectedId="l1"
        showContinue={false}
      />,
    );

    expect(screen.getByText("This week")).toBeDefined();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("shows the meta line, leaving out a missing subject", () => {
    render(
      <LectureList
        lectures={[
          lecture({ id: "l1", title: "Nutrition in Plants", publishedAt: "2026-11-10T04:00:00.000Z", durationMs: 2_520_000 }),
          lecture({ id: "l2", title: "Assembly talk", subject: null, publishedAt: "2026-11-11T04:00:00.000Z", durationMs: 600_000 }),
        ]}
        selectedId={null}
        showContinue={false}
      />,
    );

    expect(screen.getByText("Science · 10 Nov · 42 min")).toBeDefined();
    expect(screen.getByText("11 Nov · 10 min")).toBeDefined();
  });

  it("marks new lectures, done lectures and shows progress only for partly played ones", () => {
    render(
      <LectureList
        lectures={[
          lecture({ id: "l1", title: "Unopened", positionMs: null }),
          lecture({ id: "l2", title: "Finished", positionMs: 2_400_000, durationMs: 2_520_000 }),
          lecture({ id: "l3", title: "Halfway", positionMs: 1_260_000, durationMs: 2_520_000 }),
        ]}
        selectedId={null}
        showContinue={false}
      />,
    );

    const unopened = screen.getByRole("link", { name: /Unopened/ });
    const finished = screen.getByRole("link", { name: /Finished/ });
    const halfway = screen.getByRole("link", { name: /Halfway/ });
    expect(within(unopened).getByText("New")).toBeDefined();
    expect(within(finished).getByText("Done")).toBeDefined();
    expect(within(halfway).getByRole("progressbar", { name: "Played" }).getAttribute("aria-valuenow")).toBe("50");
    expect(within(unopened).queryByRole("progressbar")).toBeNull();
    expect(within(finished).queryByRole("progressbar")).toBeNull();
  });

  it("marks the selected lecture as the current page", () => {
    render(
      <LectureList
        lectures={[lecture({ id: "l1", title: "Nutrition in Plants" }), lecture({ id: "l2", title: "Fractions" })]}
        selectedId="l2"
        showContinue={false}
      />,
    );

    expect(screen.getByRole("link", { name: /Fractions/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: /Nutrition in Plants/ }).hasAttribute("aria-current")).toBe(false);
  });

  it("filters by subject and hides the Continue card unless all subjects are shown", async () => {
    const user = userEvent.setup();
    render(
      <LectureList
        lectures={[
          lecture({ id: "l1", title: "Nutrition in Plants", subject: "Science", positionMs: 600_000 }),
          lecture({ id: "l2", title: "Fractions", subject: "Maths" }),
        ]}
        selectedId={null}
        showContinue
      />,
    );

    expect(screen.getByRole("heading", { name: "Continue" })).toBeDefined();

    await user.click(screen.getByRole("combobox", { name: "Subject" }));
    await user.click(screen.getByRole("option", { name: "Maths" }));

    expect(screen.getByRole("link", { name: /Fractions/ })).toBeDefined();
    expect(screen.queryByRole("link", { name: /Nutrition in Plants/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Continue" })).toBeNull();
  });

  it("offers All subjects and each distinct subject in alphabetical order", async () => {
    const user = userEvent.setup();
    render(
      <LectureList
        lectures={[
          lecture({ id: "l1", title: "A", subject: "Science" }),
          lecture({ id: "l2", title: "B", subject: "Maths" }),
          lecture({ id: "l3", title: "C", subject: "Science" }),
          lecture({ id: "l4", title: "D", subject: null }),
        ]}
        selectedId={null}
        showContinue={false}
      />,
    );

    await user.click(screen.getByRole("combobox", { name: "Subject" }));

    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "All subjects",
      "Maths",
      "Science",
    ]);
  });

  it("points the Continue card at the newest partly played lecture", () => {
    render(
      <LectureList
        lectures={[
          lecture({ id: "l1", title: "Brand new", positionMs: null }),
          lecture({ id: "l2", title: "Halfway", positionMs: 260_000, durationMs: 2_520_000 }),
        ]}
        selectedId={null}
        showContinue
      />,
    );

    const resume = screen.getByRole("link", { name: "Resume" });
    expect(resume.getAttribute("href")).toBe("/lectures/l2");
    expect(screen.getByText("4:20 / 42:00")).toBeDefined();
  });

  it("explains an empty list", () => {
    render(<LectureList lectures={[]} selectedId={null} showContinue />);

    expect(screen.getByText("No lectures yet. When your teacher shares a lecture, it shows up here.")).toBeDefined();
    expect(screen.queryByRole("combobox")).toBeNull();
  });
});
