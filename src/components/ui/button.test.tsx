// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, buttonClass } from "./button";

afterEach(cleanup);

describe("Button", () => {
  it("is a plain button by default, so it never submits a surrounding form", async () => {
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    render(
      <form onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)}>
        <Button>Save as draft</Button>
      </form>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Save as draft" }));

    expect(screen.getByRole("button", { name: "Save as draft" })).toHaveProperty("type", "button");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits its form when given type submit", async () => {
    const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault());
    render(
      <form onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)}>
        <Button type="submit">Ask</Button>
      </form>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Ask" }));

    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("calls onClick when pressed", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Resume</Button>);

    await userEvent.click(screen.getByRole("button", { name: "Resume" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("while pending, is disabled and busy but keeps its label as its name", async () => {
    const onClick = vi.fn();
    render(
      <Button pending onClick={onClick}>
        Share with Class 7-B
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Share with Class 7-B" });

    await userEvent.click(button);

    expect(button).toHaveProperty("disabled", true);
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(onClick).not.toHaveBeenCalled();
  });

  it("while pending, keeps the label in the layout so the width does not change", () => {
    render(<Button pending>Share with Class 7-B</Button>);

    const label = screen.getByText("Share with Class 7-B");

    expect(label.className).toContain("opacity-0");
  });

  it("is not busy when only disabled", () => {
    render(<Button disabled>Got it</Button>);

    const button = screen.getByRole("button", { name: "Got it" });

    expect(button).toHaveProperty("disabled", true);
    expect(button.hasAttribute("aria-busy")).toBe(false);
  });

  it("applies the variant, size and shape classes, with className last", () => {
    render(
      <Button variant="outline" size={32} shape="pill" className="w-full">
        Play from here
      </Button>,
    );

    const classes = screen.getByRole("button", { name: "Play from here" }).className.split(" ");

    expect(classes).toEqual(expect.arrayContaining(["border-strong", "border-ink", "h-8", "text-13", "rounded-pill"]));
    expect(classes.at(-1)).toBe("w-full");
  });
});

describe("buttonClass", () => {
  it("defaults to a 44px primary rectangle", () => {
    const classes = buttonClass().split(" ");

    expect(classes).toEqual(expect.arrayContaining(["bg-ink", "text-canvas", "h-11", "rounded-row"]));
  });

  it("gives 48px and 52px rectangles the control radius", () => {
    expect(buttonClass({ size: 48 }).split(" ")).toContain("rounded-control");
    expect(buttonClass({ size: 52 }).split(" ")).toContain("rounded-control");
  });

  it("gives the 32px pill a 44px hit area through a pseudo-element", () => {
    const classes = buttonClass({ variant: "quiet", size: 32, shape: "pill" }).split(" ");

    expect(classes).toEqual(expect.arrayContaining(["relative", "before:absolute", "before:-inset-y-1.5"]));
  });

  it("styles a danger button as text only", () => {
    const classes = buttonClass({ variant: "danger" }).split(" ");

    expect(classes).toContain("text-danger");
    expect(classes.some((name) => name.startsWith("bg-") || name.startsWith("border"))).toBe(false);
  });
});
