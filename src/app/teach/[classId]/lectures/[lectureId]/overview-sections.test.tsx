// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MostAskedMoments } from "./most-asked-moments";
import { StuckChart } from "./stuck-chart";

afterEach(cleanup);

describe("StuckChart", () => {
  it("gives screen readers the raw count per minute, not the smoothed bar heights", () => {
    render(<StuckChart stuckByMinute={[0.35, 1, 0.35]} asksByMinute={[0, 1, 0]} durationMs={3 * 60_000} />);

    const table = screen.getByRole("table", { name: "Questions by minute" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByRole("rowheader").textContent)).toEqual([
      "Minute 0–1",
      "Minute 1–2",
      "Minute 2–3",
    ]);
    expect(rows.map((row) => within(row).getByRole("cell").textContent)).toEqual(["0", "1", "0"]);
  });

  it("says the bars count questions asked and are smoothed", () => {
    render(<StuckChart stuckByMinute={[0.35, 1, 0.35]} asksByMinute={[0, 1, 0]} durationMs={3 * 60_000} />);

    expect(screen.getByRole("heading", { name: "Questions by minute" })).toBeDefined();
    expect(
      screen.getByText("Questions students asked about each minute. Bars are smoothed across neighbouring minutes."),
    ).toBeDefined();
  });

  it("ends the axis with the lecture length in minutes", () => {
    const asks = Array.from({ length: 42 }, (_, minute) => (minute === 0 ? 1 : 0));
    const { container } = render(<StuckChart stuckByMinute={asks} asksByMinute={asks} durationMs={42 * 60_000} />);

    const axis = container.querySelector("[aria-hidden] .font-mono");
    expect(Array.from(axis?.children ?? []).map((label) => label.textContent)).toEqual(["0", "11", "21", "32", "42 min"]);
  });

  it("says so when nobody has asked anything yet", () => {
    render(<StuckChart stuckByMinute={[0, 0]} asksByMinute={[0, 0]} durationMs={2 * 60_000} />);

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
