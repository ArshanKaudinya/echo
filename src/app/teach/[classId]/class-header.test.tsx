// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClassHeader } from "./class-header";
import { ClassChoiceProvider } from "./class-picker";

const push = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegments: () => [],
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  push.mockReset();
});

const classes = [
  { id: "c1", name: "Class 7-B", subject: "Science" },
  { id: "c2", name: "Class 8-C", subject: null },
];

function renderHeader() {
  return render(
    <ClassChoiceProvider classId="c1" classes={classes}>
      <ClassHeader teacherName="Ms. Verma" classId="c1" />
    </ClassChoiceProvider>,
  );
}

describe("ClassHeader", () => {
  it("labels the current class with its subject and marks Lectures as the current tab", () => {
    renderHeader();

    expect(screen.getByRole("combobox", { name: "Class" }).textContent).toBe("Class 7-B · Science");
    expect(screen.getByRole("link", { name: "Lectures" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Record" }).getAttribute("href")).toBe("/teach/c1/record");
  });

  it("goes to the picked class", async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole("combobox", { name: "Class" }));
    await user.click(screen.getByRole("option", { name: "Class 8-C" }));

    expect(push).toHaveBeenCalledWith("/teach/c2");
  });

  it("goes to class creation from the last option", async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole("combobox", { name: "Class" }));
    await user.click(screen.getByRole("option", { name: "+ New class" }));

    expect(push).toHaveBeenCalledWith("/teach/new");
  });
});
