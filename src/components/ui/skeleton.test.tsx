// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Skeleton, SkeletonRegion } from "./skeleton";

afterEach(cleanup);

describe("Skeleton", () => {
  it("is hidden from assistive technology and pulses only when motion is allowed", () => {
    const { container } = render(<Skeleton className="h-4 w-20" />);

    const placeholder = container.firstElementChild;

    expect(placeholder?.getAttribute("aria-hidden")).toBe("true");
    expect(placeholder?.className).toContain("motion-safe:animate-pulse");
    expect(placeholder?.className).toContain("h-4 w-20");
  });

  it("rounds a round placeholder fully", () => {
    const { container } = render(<Skeleton shape="round" className="size-9" />);

    expect(container.firstElementChild?.className).toContain("rounded-pill");
  });
});

describe("SkeletonRegion", () => {
  it("is busy and reads as its visually hidden label alone", () => {
    const { container } = render(
      <SkeletonRegion label="Loading…">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-32" />
      </SkeletonRegion>,
    );

    const region = container.firstElementChild;

    expect(region?.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Loading…").className).toBe("sr-only");
    expect(region?.textContent).toBe("Loading…");
  });
});
