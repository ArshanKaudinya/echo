// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LecturePicker } from "./lecture-picker";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(cleanup);

describe("LecturePicker", () => {
  it("labels unshared lectures as drafts and opens the lecture picked", async () => {
    render(
      <LecturePicker
        classId="c1"
        lectures={[
          { id: "l3", title: "Light: mirrors", status: "draft" },
          { id: "l2", title: "Nutrition in Plants", status: "published" },
        ]}
        selectedId="l2"
      />,
    );

    await userEvent.click(screen.getByRole("combobox", { name: "Lecture" }));
    expect(screen.getByRole("option", { name: "Nutrition in Plants" }).getAttribute("aria-selected")).toBe("true");
    await userEvent.click(screen.getByRole("option", { name: "Light: mirrors (draft)" }));

    expect(push).toHaveBeenCalledWith("/teach/c1/lectures/l3");
  });
});
