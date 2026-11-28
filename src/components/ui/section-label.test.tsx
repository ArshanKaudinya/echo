// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SectionLabel } from "./section-label";

afterEach(cleanup);

describe("SectionLabel", () => {
  it("renders a heading at the level the caller chooses", () => {
    render(<SectionLabel level={2}>This week</SectionLabel>);

    expect(screen.getByRole("heading", { level: 2, name: "This week" })).toBeDefined();
  });

  it("renders a paragraph, not a heading, without a level", () => {
    render(<SectionLabel>Continue</SectionLabel>);

    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Continue").tagName).toBe("P");
  });

  it("is mono, uppercase and 11px by default, 12px when asked", () => {
    render(
      <>
        <SectionLabel>Class doubts</SectionLabel>
        <SectionLabel size={12}>Language</SectionLabel>
      </>,
    );

    expect(screen.getByText("Class doubts").className.split(" ")).toEqual(
      expect.arrayContaining(["font-mono", "uppercase", "tracking-label", "text-11"]),
    );
    expect(screen.getByText("Language").className.split(" ")).toContain("text-12");
  });
});
