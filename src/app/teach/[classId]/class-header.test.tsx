// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { ClassHeader } from "./class-header";
import { ClassChoiceProvider } from "./class-picker";

const navigation = vi.hoisted(() => ({ push: vi.fn(), segments: [] as string[] }));

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegments: () => navigation.segments,
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  navigation.push.mockReset();
  navigation.segments = [];
});

const classes = [
  { id: "c1", name: "Class 7-B", subject: "Science" },
  { id: "c2", name: "Class 8-C", subject: null },
];

function renderHeader() {
  return render(
    <ToastProvider>
      <ClassChoiceProvider classId="c1" classes={classes}>
        <ClassHeader teacherName="Ms. Verma" classId="c1" language="en" />
      </ClassChoiceProvider>
    </ToastProvider>,
  );
}

describe("ClassHeader", () => {
  it("labels the current class with its subject and offers recording, with no section tabs", () => {
    renderHeader();

    expect(screen.getByRole("combobox", { name: "Class" }).textContent).toBe("Science · Class 7-B");
    expect(screen.getByRole("link", { name: "Record a lecture" }).getAttribute("href")).toBe("/teach/c1/record");
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("links Echo to the teacher's classes and opens the account menu with their name", () => {
    renderHeader();

    expect(screen.getByRole("link", { name: "Echo, home" }).getAttribute("href")).toBe("/teach");
    expect(screen.getByRole("button", { name: /Ms\. Verma/ })).toBeDefined();
  });

  it("goes to the picked class's page from a lecture", async () => {
    const user = userEvent.setup();
    navigation.segments = ["lectures", "l9"];
    renderHeader();

    await user.click(screen.getByRole("combobox", { name: "Class" }));
    await user.click(screen.getByRole("option", { name: "Class 8-C" }));

    expect(navigation.push).toHaveBeenCalledWith("/teach/c2");
  });

  it("stays on the record page when switching class there", async () => {
    const user = userEvent.setup();
    navigation.segments = ["record"];
    renderHeader();

    await user.click(screen.getByRole("combobox", { name: "Class" }));
    await user.click(screen.getByRole("option", { name: "Class 8-C" }));

    expect(navigation.push).toHaveBeenCalledWith("/teach/c2/record");
  });

  it("goes to class creation from the last option", async () => {
    const user = userEvent.setup();
    renderHeader();

    await user.click(screen.getByRole("combobox", { name: "Class" }));
    await user.click(screen.getByRole("option", { name: "+ New class" }));

    expect(navigation.push).toHaveBeenCalledWith("/teach/new");
  });
});
