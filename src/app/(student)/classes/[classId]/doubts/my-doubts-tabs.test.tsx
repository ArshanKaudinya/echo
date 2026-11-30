// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { MyDoubtsTabs } from "./my-doubts-tabs";

afterEach(cleanup);

describe("MyDoubtsTabs", () => {
  it("shows the first group with a count on every tab, then another group when its tab is picked", async () => {
    const user = userEvent.setup();
    render(
      <MyDoubtsTabs
        label="My doubts by where they stand"
        tabs={[
          { group: "stillUnclear", label: "Still unclear", count: 2, list: <p>Why does more pressure make more ammonia?</p> },
          { group: "done", label: "Done", count: 1, list: <p>Explain this simply</p> },
        ]}
      />,
    );

    expect(screen.getByRole("tablist", { name: "My doubts by where they stand" })).toBeTruthy();
    expect(screen.getByRole("tabpanel", { name: "Still unclear 2" }).textContent).toBe(
      "Why does more pressure make more ammonia?",
    );
    expect(screen.queryByText("Explain this simply")).toBeNull();

    await user.click(screen.getByRole("tab", { name: "Done 1" }));

    expect(screen.getByRole("tabpanel", { name: "Done 1" }).textContent).toBe("Explain this simply");
    expect(screen.queryByText("Why does more pressure make more ammonia?")).toBeNull();
  });

  it("heads a single group instead of showing one lone tab", () => {
    render(
      <MyDoubtsTabs
        label="My doubts by where they stand"
        tabs={[{ group: "inClass", label: "In class", count: 1, list: <p>What is the Haber process making?</p> }]}
      />,
    );

    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("heading", { name: "In class · 1" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "In class · 1" }).textContent).toContain("What is the Haber process making?");
  });
});
