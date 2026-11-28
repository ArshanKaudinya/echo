// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getMessages } from "@/i18n/messages";
import { TeacherTranscript } from "./teacher-transcript";

afterEach(cleanup);

const { teacher: t } = getMessages("en");

const lines = [
  { id: "9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a01", startMs: 5_000, endMs: 40_000, text: "Good morning, everyone.", askCount: 0 },
  { id: "9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a02", startMs: 40_000, endMs: 75_000, text: "We are heterotrophs.", askCount: 1 },
  { id: "9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a03", startMs: 760_000, endMs: 785_000, text: "Chlorophyll traps sunlight.", askCount: 10 },
];

describe("TeacherTranscript", () => {
  it("shows each line's time and how many doubts it drew", () => {
    render(<TeacherTranscript lines={lines} focusedLineId={null} t={t} />);

    const transcript = screen.getByRole("region", { name: "Transcript" });
    expect(transcript.textContent).toContain("0:05Good morning, everyone.");
    expect(screen.getByText("1 doubt")).toBeDefined();
    expect(screen.getByText("10 doubts")).toBeDefined();
    expect(screen.queryByText("0 doubts")).toBeNull();
  });

  it("marks the focused line and scrolls it into view", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<TeacherTranscript lines={lines} focusedLineId="9a3e1c52-7b1d-4f0e-8c6a-1b2d3e4f5a03" t={t} />);

    const focused = screen.getByText("Chlorophyll traps sunlight.").closest("[aria-current]");
    expect(focused?.getAttribute("aria-current")).toBe("true");
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(scrollIntoView.mock.contexts[0]).toBe(focused);
  });

  it("ignores a line id that is not in this lecture", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    render(<TeacherTranscript lines={lines} focusedLineId="not-a-line" t={t} />);

    expect(document.querySelector("[aria-current]")).toBeNull();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("says when there is no transcript yet", () => {
    render(<TeacherTranscript lines={[]} focusedLineId={null} t={t} />);

    expect(screen.getByText("No transcript yet.")).toBeDefined();
  });
});
