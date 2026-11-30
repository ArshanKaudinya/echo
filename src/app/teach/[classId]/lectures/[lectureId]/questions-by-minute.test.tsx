// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QuestionsByMinute } from "./questions-by-minute";

afterEach(cleanup);

const chlorophyll = { id: "line-1", startMs: 760_000, endMs: 770_000, text: "Chlorophyll traps sunlight.", askCount: 10 };
const themselves = { id: "line-2", startMs: 250_000, endMs: 255_000, text: "They make it themselves.", askCount: 1 };

function minutes(count: number, asks: Record<number, number>): number[] {
  return Array.from({ length: count }, (_, minute) => asks[minute] ?? 0);
}

describe("QuestionsByMinute", () => {
  it("folds the chart away behind a summary that says how many questions and where", () => {
    const { container } = render(
      <QuestionsByMinute
        asksByMinute={minutes(42, { 4: 1, 12: 10 })}
        durationMs={42 * 60_000}
        mostAsked={[chlorophyll, themselves]}
      />,
    );

    const details = container.querySelector("details");
    expect(details?.open).toBe(false);
    expect(container.querySelector("summary")?.textContent).toBe("▸Questions by minute11 questions, most around 12:40");
  });

  it("charts the raw count per minute, with a table for screen readers", () => {
    render(<QuestionsByMinute asksByMinute={[0, 1, 0]} durationMs={3 * 60_000} mostAsked={[{ ...themselves, startMs: 70_000 }]} />);

    const table = screen.getByRole("table", { name: "Questions by minute", hidden: true });
    const rows = within(table).getAllByRole("row", { hidden: true }).slice(1);
    expect(rows.map((row) => within(row).getByRole("rowheader", { hidden: true }).textContent)).toEqual([
      "Minute 0–1",
      "Minute 1–2",
      "Minute 2–3",
    ]);
    expect(rows.map((row) => within(row).getByRole("cell", { hidden: true }).textContent)).toEqual(["0", "1", "0"]);
  });

  it("ends the axis with the lecture length in minutes", () => {
    const { container } = render(
      <QuestionsByMinute asksByMinute={minutes(42, { 0: 1 })} durationMs={42 * 60_000} mostAsked={[{ ...themselves, startMs: 0 }]} />,
    );

    const axis = container.querySelector("[aria-hidden] .font-mono");
    expect(Array.from(axis?.children ?? []).map((label) => label.textContent)).toEqual(["0", "11", "21", "32", "42 min"]);
  });

  it("gives a lecture under three minutes a sentence instead of bars", () => {
    const { container } = render(
      <QuestionsByMinute
        asksByMinute={[3, 0]}
        durationMs={2 * 60_000}
        mostAsked={[{ id: "line-3", startMs: 14_000, endMs: 18_000, text: "Plants make food.", askCount: 3 }]}
      />,
    );

    expect(container.querySelector("summary")?.textContent).toContain("3 questions around 0:14");
    expect(screen.queryByRole("table", { hidden: true })).toBeNull();
    expect(screen.getAllByRole("link", { hidden: true }).map((link) => link.getAttribute("href"))).toEqual([
      "?view=transcript&line=line-3",
    ]);
  });

  it("ranks the most-asked lines, each linking to its place in the transcript, never saying who asked", () => {
    render(<QuestionsByMinute asksByMinute={minutes(15, { 4: 1, 12: 10 })} durationMs={15 * 60_000} mostAsked={[chlorophyll, themselves]} />);

    const links = screen.getAllByRole("link", { hidden: true });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "?view=transcript&line=line-1",
      "?view=transcript&line=line-2",
    ]);
    expect(links.map((link) => link.textContent)).toEqual([
      "12:40Chlorophyll traps sunlight.Asked 10 times10",
      "4:10They make it themselves.Asked once1",
    ]);
  });

  it("says so, with nothing to unfold, when nobody has asked anything yet", () => {
    const { container } = render(<QuestionsByMinute asksByMinute={[0, 0, 0, 0]} durationMs={4 * 60_000} mostAsked={[]} />);

    expect(container.querySelector("details")).toBeNull();
    expect(screen.getByRole("heading", { name: "Questions by minute" })).toBeDefined();
    expect(screen.getByText("No doubts on this lecture yet.")).toBeDefined();
  });
});
