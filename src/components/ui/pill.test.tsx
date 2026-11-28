// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Pill } from "./pill";

afterEach(cleanup);

describe("Pill", () => {
  it("colours each variant from its token", () => {
    render(
      <>
        <Pill variant="highlight">New</Pill>
        <Pill variant="success">Understood</Pill>
        <Pill variant="neutral">Answered</Pill>
      </>,
    );

    expect(screen.getByText("New").className.split(" ")).toContain("bg-highlight");
    expect(screen.getByText("Understood").className.split(" ")).toContain("bg-success");
    expect(screen.getByText("Answered").className.split(" ")).toContain("bg-progress-track");
  });

  it("is 12px by default and 13px with more padding when asked", () => {
    render(
      <>
        <Pill variant="highlight">New</Pill>
        <Pill variant="success" size={13}>
          ✓ Taken up in class
        </Pill>
      </>,
    );

    expect(screen.getByText("New").className.split(" ")).toEqual(expect.arrayContaining(["text-12", "py-0.5"]));
    expect(screen.getByText("✓ Taken up in class").className.split(" ")).toEqual(
      expect.arrayContaining(["text-13", "py-1"]),
    );
  });
});
