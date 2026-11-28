// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { cx } from "./cx";

afterEach(cleanup);

describe("cx", () => {
  it("joins the truthy class names in order", () => {
    expect(cx("a", false, null, undefined, "", "b")).toBe("a b");
  });

  it("produces a className React renders as written", () => {
    render(<button className={cx("rounded-control", true && "bg-ink")}>Ask</button>);

    expect(screen.getByRole("button", { name: "Ask" }).className).toBe("rounded-control bg-ink");
  });
});
