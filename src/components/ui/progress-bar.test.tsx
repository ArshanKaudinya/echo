// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ProgressBar } from "./progress-bar";

afterEach(cleanup);

describe("ProgressBar", () => {
  it("exposes its label and a 0 to 100 value", () => {
    render(<ProgressBar value={0.3} label="Listened" />);

    const bar = screen.getByRole("progressbar", { name: "Listened" });

    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(bar.getAttribute("aria-valuenow")).toBe("30");
  });

  it("fills to the same percentage it announces", () => {
    render(<ProgressBar value={0.304} label="Listened" />);

    const fill = screen.getByRole("progressbar", { name: "Listened" }).firstElementChild as HTMLElement;

    expect(fill.style.width).toBe("30%");
  });

  it("clamps values outside 0 to 1", () => {
    render(
      <>
        <ProgressBar value={1.4} label="Over" />
        <ProgressBar value={-0.2} label="Under" />
        <ProgressBar value={Number.NaN} label="Unknown" />
      </>,
    );

    expect(screen.getByRole("progressbar", { name: "Over" }).getAttribute("aria-valuenow")).toBe("100");
    expect(screen.getByRole("progressbar", { name: "Under" }).getAttribute("aria-valuenow")).toBe("0");
    expect(screen.getByRole("progressbar", { name: "Unknown" }).getAttribute("aria-valuenow")).toBe("0");
  });

  it("is 4px tall by default and 6px when asked", () => {
    render(
      <>
        <ProgressBar value={0.5} label="Row" />
        <ProgressBar value={0.5} label="Continue" size={6} />
      </>,
    );

    expect(screen.getByRole("progressbar", { name: "Row" }).className.split(" ")).toContain("h-1");
    expect(screen.getByRole("progressbar", { name: "Continue" }).className.split(" ")).toContain("h-1.5");
  });
});
