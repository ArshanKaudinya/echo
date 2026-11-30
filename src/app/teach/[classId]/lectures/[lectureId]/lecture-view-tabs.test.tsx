// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LectureViewTabs } from "./lecture-view-tabs";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

afterEach(() => {
  cleanup();
  replace.mockReset();
});

describe("LectureViewTabs", () => {
  it("lists the views in order, with the doubts needing a reply and the titled moments counted", () => {
    render(
      <LectureViewTabs lecturePath="/teach/c1/lectures/l1" view="doubts" needsReplyCount={4} titledMomentCount={2}>
        <p>Doubts</p>
      </LectureViewTabs>,
    );

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Needs a reply4",
      "Practice",
      "Key moments2",
      "Transcript",
    ]);
    expect(screen.getByRole("tab", { name: /Needs a reply/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel", { name: /Needs a reply/ }).textContent).toBe("Doubts");
  });

  it("switches view through the URL, keeping the scroll position", async () => {
    render(
      <LectureViewTabs lecturePath="/teach/c1/lectures/l1" view="doubts" needsReplyCount={0} titledMomentCount={0}>
        <p>Doubts</p>
      </LectureViewTabs>,
    );

    await userEvent.click(screen.getByRole("tab", { name: "Transcript" }));

    expect(replace).toHaveBeenCalledWith("/teach/c1/lectures/l1?view=transcript", { scroll: false });
  });

  it("goes back to the bare lecture URL for Needs a reply", async () => {
    render(
      <LectureViewTabs lecturePath="/teach/c1/lectures/l1" view="moments" needsReplyCount={0} titledMomentCount={1}>
        <p>Moments</p>
      </LectureViewTabs>,
    );

    await userEvent.click(screen.getByRole("tab", { name: "Needs a reply" }));

    expect(replace).toHaveBeenCalledWith("/teach/c1/lectures/l1", { scroll: false });
  });
});
