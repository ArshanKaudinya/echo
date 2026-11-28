// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { TextField } from "./text-field";

afterEach(cleanup);

describe("TextField", () => {
  it("labels its input with a visible label", () => {
    render(<TextField label="Topic" name="title" />);

    const input = screen.getByRole("textbox", { name: "Topic" });

    expect(input.getAttribute("name")).toBe("title");
    expect(screen.getByText("Topic").className).not.toContain("sr-only");
  });

  it("keeps the label for screen readers when it is visually hidden", () => {
    render(<TextField label="Your doubt" hideLabel placeholder="Ask a doubt…" />);

    expect(screen.getByRole("textbox", { name: "Your doubt" }).getAttribute("placeholder")).toBe("Ask a doubt…");
    expect(screen.getByText("Your doubt").className).toBe("sr-only");
  });

  it("passes native input props through and stays uncontrolled for forms", async () => {
    render(
      <form aria-label="Record">
        <TextField label="Topic" name="title" defaultValue="How animals get energy" required />
      </form>,
    );
    const input = screen.getByRole("textbox", { name: "Topic" });

    await userEvent.clear(input);
    await userEvent.type(input, "Light: mirrors");

    expect(input).toHaveProperty("required", true);
    expect(new FormData(screen.getByRole("form", { name: "Record" }) as HTMLFormElement).get("title")).toBe(
      "Light: mirrors",
    );
  });

  it("forwards ref to the input so callers can focus it", () => {
    let input: HTMLInputElement | null = null;
    render(
      <TextField
        label="Your doubt"
        ref={(element) => {
          input = element;
        }}
      />,
    );

    expect(input).toBe(screen.getByRole("textbox", { name: "Your doubt" }));
  });

  it("uses a white fill and control radius by default", () => {
    render(<TextField label="Topic" />);

    expect(screen.getByRole("textbox", { name: "Topic" }).className.split(" ")).toEqual(
      expect.arrayContaining(["bg-surface", "rounded-control", "h-12"]),
    );
  });

  it("turns white on focus in the canvas variant and takes the radius it is given", () => {
    render(<TextField label="Your doubt" variant="canvas" radius="menu" />);

    expect(screen.getByRole("textbox", { name: "Your doubt" }).className.split(" ")).toEqual(
      expect.arrayContaining(["bg-canvas", "focus:bg-surface", "rounded-menu"]),
    );
  });

  it("shows focus with an ink border instead of the global outline", () => {
    render(<TextField label="Topic" />);

    expect(screen.getByRole("textbox", { name: "Topic" }).className.split(" ")).toEqual(
      expect.arrayContaining(["focus:border-ink", "focus:outline-hidden"]),
    );
  });

  it("applies className to the field wrapper for layout", () => {
    render(<TextField label="Your doubt" className="flex-1" />);

    const input = screen.getByRole("textbox", { name: "Your doubt" });

    expect(input.className.split(" ")).not.toContain("flex-1");
    expect(input.closest("label")?.className.split(" ")).toContain("flex-1");
  });
});
