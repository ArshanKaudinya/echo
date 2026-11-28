// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LectureViewTabs } from "./lecture-view-tabs";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

afterEach(cleanup);

describe("LectureViewTabs", () => {
  it("switches to the transcript through the URL, keeping the scroll position", async () => {
    replace.mockReset();
    render(<LectureViewTabs lecturePath="/teach/c1/lectures/l1" view="overview" />);

    expect(screen.getByRole("radio", { name: "Overview" })).toHaveProperty("checked", true);
    await userEvent.click(screen.getByRole("radio", { name: "Transcript" }));

    expect(replace).toHaveBeenCalledWith("/teach/c1/lectures/l1?view=transcript", { scroll: false });
  });

  it("goes back to the bare lecture URL for the overview", async () => {
    replace.mockReset();
    render(<LectureViewTabs lecturePath="/teach/c1/lectures/l1" view="transcript" />);

    await userEvent.click(screen.getByRole("radio", { name: "Overview" }));

    expect(replace).toHaveBeenCalledWith("/teach/c1/lectures/l1", { scroll: false });
  });
});
