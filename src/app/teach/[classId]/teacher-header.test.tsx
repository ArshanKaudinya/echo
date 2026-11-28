// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TeacherHeader } from "./teacher-header";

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

describe("TeacherHeader", () => {
  it("labels the current class with its subject and marks Lectures as the current tab", () => {
    render(<TeacherHeader teacherName="Ms. Verma" classId="c1" classes={classes} />);

    const [widePicker] = screen.getAllByRole("combobox", { name: "Class" });
    expect(widePicker!.textContent).toBe("Class 7-B · Science");
    expect(screen.getByRole("link", { name: "Lectures" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Record" }).getAttribute("href")).toBe("/teach/c1/record");
  });

  it("goes to the picked class", async () => {
    const user = userEvent.setup();
    render(<TeacherHeader teacherName="Ms. Verma" classId="c1" classes={classes} />);

    const [widePicker] = screen.getAllByRole("combobox", { name: "Class" });
    await user.click(widePicker!);
    await user.click(screen.getByRole("option", { name: "Class 8-C" }));

    expect(push).toHaveBeenCalledWith("/teach/c2");
  });

  it("goes to class creation from the last option", async () => {
    const user = userEvent.setup();
    render(<TeacherHeader teacherName="Ms. Verma" classId="c1" classes={classes} />);

    const [, phonePicker] = screen.getAllByRole("combobox", { name: "Class" });
    await user.click(phonePicker!);
    await user.click(screen.getByRole("option", { name: "+ New class" }));

    expect(push).toHaveBeenCalledWith("/teach/new");
  });
});
