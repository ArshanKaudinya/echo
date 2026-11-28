// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IconButton } from "./icon-button";

afterEach(cleanup);

describe("IconButton", () => {
  it("is named by its label, not by the icon inside it", () => {
    render(
      <IconButton label="Close">
        <span aria-hidden="true">✕</span>
      </IconButton>,
    );

    expect(screen.getByRole("button", { name: "Close" })).toBeDefined();
  });

  it("calls onClick when pressed", async () => {
    const onClick = vi.fn();
    render(
      <IconButton label="Back" onClick={onClick}>
        ←
      </IconButton>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("passes native state through, such as aria-pressed", () => {
    render(
      <IconButton label="Speak your doubt" variant="primary" aria-pressed={true}>
        ●
      </IconButton>,
    );

    expect(screen.getByRole("button", { name: "Speak your doubt", pressed: true })).toBeDefined();
  });

  it("is a 44px square with the control radius by default", () => {
    render(<IconButton label="Back">←</IconButton>);

    const classes = screen.getByRole("button", { name: "Back" }).className.split(" ");

    expect(classes).toEqual(expect.arrayContaining(["size-tap", "rounded-control"]));
  });

  it("gives the 28px size a 44px hit area through a pseudo-element", () => {
    render(
      <IconButton label="Close" size={28}>
        ✕
      </IconButton>,
    );

    const classes = screen.getByRole("button", { name: "Close" }).className.split(" ");

    expect(classes).toEqual(expect.arrayContaining(["size-7", "rounded-small", "before:absolute", "before:-inset-2"]));
  });

  it("renders the circle shape filled with ink for the primary variant", () => {
    render(
      <IconButton label="Play" variant="primary" shape="circle">
        ▶
      </IconButton>,
    );

    const classes = screen.getByRole("button", { name: "Play" }).className.split(" ");

    expect(classes).toEqual(expect.arrayContaining(["bg-ink", "text-canvas", "rounded-pill"]));
  });
});
