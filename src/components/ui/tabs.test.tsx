// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Tabs, tabPanelId } from "./tabs";

afterEach(cleanup);

type View = "ask" | "yours" | "class";

function Harness() {
  const [selected, setSelected] = useState<View>("ask");
  return (
    <Tabs
      label="Doubts"
      idPrefix="doubts"
      tabs={[
        { value: "ask", label: "Ask" },
        { value: "yours", label: "Yours", count: 3 },
        { value: "class", label: "Class", count: 0 },
      ]}
      selected={selected}
      onSelect={setSelected}
    />
  );
}

describe("Tabs", () => {
  it("names a tablist, shows non-zero counts and points each tab at its panel", () => {
    render(<Harness />);

    expect(screen.getByRole("tablist", { name: "Doubts" })).toBeTruthy();
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Ask", "Yours3", "Class"]);
    expect(screen.getByRole("tab", { name: "Ask" }).getAttribute("aria-controls")).toBe(tabPanelId("doubts", "ask"));
  });

  it("keeps only the selected tab in the tab order and selects on click", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole("tab", { name: "Class" }));

    expect(screen.getByRole("tab", { name: "Class" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("tab").map((tab) => tab.tabIndex)).toEqual([-1, -1, 0]);
  });

  it("moves with the arrows, wrapping around, and with Home and End", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("tab", { name: "Ask" }));

    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement?.textContent).toBe("Class");
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement?.textContent).toBe("Ask");
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Class" }).getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Home}");
    expect(screen.getByRole("tab", { name: "Ask" }).getAttribute("aria-selected")).toBe("true");
  });
});
