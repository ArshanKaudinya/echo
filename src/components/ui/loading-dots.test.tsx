// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LoadingDots } from "./loading-dots";

afterEach(cleanup);

describe("LoadingDots", () => {
  it("is a status region named by its visually hidden label", () => {
    render(<LoadingDots label="Answering" />);

    const status = screen.getByRole("status");

    expect(status.textContent).toBe("Answering");
    expect(screen.getByText("Answering").className).toBe("sr-only");
  });

  it("staggers three dots by 0.15s and stops them under reduced motion", () => {
    render(<LoadingDots label="Answering" />);

    const dots = Array.from(screen.getByRole("status").querySelectorAll<HTMLElement>("[aria-hidden] > span"));

    expect(dots.map((dot) => dot.style.animationDelay)).toEqual(["0ms", "150ms", "300ms"]);
    expect(dots.every((dot) => dot.className.includes("motion-reduce:animate-none"))).toBe(true);
  });
});
