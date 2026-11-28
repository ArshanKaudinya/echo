// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SegmentedControl } from "./segmented-control";

afterEach(cleanup);

type View = "overview" | "transcript";

function ViewTabs({ onChange }: { onChange: (view: View) => void }) {
  const [view, setView] = useState<View>("overview");
  return (
    <SegmentedControl
      legend="View"
      hideLegend
      name="view"
      layout="fit"
      options={[
        { value: "overview", label: "Overview" },
        { value: "transcript", label: "Transcript" },
      ]}
      value={view}
      onChange={(next) => {
        setView(next);
        onChange(next);
      }}
    />
  );
}

describe("SegmentedControl", () => {
  it("is a group named by its legend with the current value checked", () => {
    render(<ViewTabs onChange={() => {}} />);

    const group = screen.getByRole("group", { name: "View" });
    expect(group).toBeDefined();
    expect(screen.getByRole("radio", { name: "Overview" })).toHaveProperty("checked", true);
    expect(screen.getByRole("radio", { name: "Transcript" })).toHaveProperty("checked", false);
  });

  it("calls onChange with the clicked option's value", async () => {
    const onChange = vi.fn();
    render(<ViewTabs onChange={onChange} />);

    await userEvent.click(screen.getByText("Transcript"));

    expect(onChange).toHaveBeenCalledWith("transcript");
    expect(screen.getByRole("radio", { name: "Transcript" })).toHaveProperty("checked", true);
  });

  it("moves the selection with the arrow keys", async () => {
    const onChange = vi.fn();
    vi.stubGlobal("CSS", { escape: (value: string) => value });
    render(<ViewTabs onChange={onChange} />);

    screen.getByRole("radio", { name: "Overview" }).focus();
    await userEvent.keyboard("{ArrowRight}");

    expect(onChange).toHaveBeenLastCalledWith("transcript");
    expect(screen.getByRole("radio", { name: "Transcript" })).toHaveProperty("checked", true);

    await userEvent.keyboard("{ArrowLeft}");

    expect(onChange).toHaveBeenLastCalledWith("overview");
    expect(screen.getByRole("radio", { name: "Overview" })).toHaveProperty("checked", true);
  });

  it("marks an option's language when it has one", () => {
    render(
      <SegmentedControl
        legend="App language"
        name="app-language"
        layout="fill"
        options={[
          { value: "en", label: "English" },
          { value: "hi", label: "हिंदी", lang: "hi" },
        ]}
        value="en"
        onChange={() => {}}
      />,
    );

    expect(screen.getByText("हिंदी").getAttribute("lang")).toBe("hi");
    expect(screen.getByText("English").hasAttribute("lang")).toBe(false);
  });
});
