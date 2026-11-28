// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MostAskedMoments } from "./most-asked-moments";
import { StuckChart } from "./stuck-chart";

afterEach(cleanup);

describe("StuckChart", () => {
  it("gives screen readers one table row per minute with the rounded value", () => {
    render(<StuckChart stuckByMinute={[0, 2.35, 6.7]} durationMs={3 * 60_000} />);

    const table = screen.getByRole("table", { name: "Where students got stuck" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(["Minute 0–10", "Minute 1–22.4", "Minute 2–36.7"]);
  });

  it("ends the axis with the lecture length in minutes", () => {
    const { container } = render(<StuckChart stuckByMinute={[1, 0, 0]} durationMs={42 * 60_000} />);

    const axis = container.querySelector("[aria-hidden] .font-mono");
    expect(Array.from(axis?.children ?? []).map((label) => label.textContent)).toEqual(["0", "11", "21", "32", "42 min"]);
  });

  it("says so when nobody has asked anything yet", () => {
    render(<StuckChart stuckByMinute={[0, 0]} durationMs={2 * 60_000} />);

    expect(screen.getByText("No doubts on this lecture yet.")).toBeDefined();
  });
});

describe("MostAskedMoments", () => {
  it("links each moment to its transcript line and shows how often it was asked, never by whom", () => {
    render(
      <MostAskedMoments
        moments={[
          { id: "line-1", startMs: 760_000, endMs: 770_000, text: "Chlorophyll traps sunlight.", askCount: 10 },
          { id: "line-2", startMs: 250_000, endMs: 255_000, text: "They make it themselves.", askCount: 1 },
        ]}
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "?view=transcript&line=line-1",
      "?view=transcript&line=line-2",
    ]);
    expect(links.map((link) => link.textContent)).toEqual([
      "12:40Chlorophyll traps sunlight.Asked 10 times10",
      "4:10They make it themselves.Asked once1",
    ]);
  });

  it("says so when no line was asked about", () => {
    render(<MostAskedMoments moments={[]} />);

    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("No doubts on this lecture yet.")).toBeDefined();
  });
});
