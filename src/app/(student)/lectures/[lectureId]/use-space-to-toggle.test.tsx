// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSpaceToToggle } from "./use-space-to-toggle";

afterEach(cleanup);

function SpaceListener({ toggle, children }: { toggle: () => void; children?: React.ReactNode }) {
  useSpaceToToggle({ toggle });
  return <>{children}</>;
}

describe("useSpaceToToggle", () => {
  it("toggles playback on Space and stops the page from scrolling", () => {
    const toggle = vi.fn();
    render(<SpaceListener toggle={toggle} />);

    const event = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);

    expect(toggle).toHaveBeenCalledOnce();
    expect(event.defaultPrevented).toBe(true);
  });

  it("toggles once while Space is held down", async () => {
    const toggle = vi.fn();
    render(<SpaceListener toggle={toggle} />);

    await userEvent.keyboard("[Space>3/]");

    expect(toggle).toHaveBeenCalledOnce();
  });

  it("ignores other keys", async () => {
    const toggle = vi.fn();
    render(<SpaceListener toggle={toggle} />);

    await userEvent.keyboard("k{Enter}");

    expect(toggle).not.toHaveBeenCalled();
  });

  it("ignores Space with a modifier held", async () => {
    const toggle = vi.fn();
    render(<SpaceListener toggle={toggle} />);

    await userEvent.keyboard("{Control>} {/Control}{Alt>} {/Alt}{Meta>} {/Meta}{Shift>} {/Shift}");

    expect(toggle).not.toHaveBeenCalled();
  });

  it("leaves Space to a focused text field", async () => {
    const toggle = vi.fn();
    render(
      <SpaceListener toggle={toggle}>
        <input aria-label="Ask a doubt" />
      </SpaceListener>,
    );

    await userEvent.type(screen.getByRole("textbox", { name: "Ask a doubt" }), "a b");

    expect(toggle).not.toHaveBeenCalled();
    expect((screen.getByRole("textbox", { name: "Ask a doubt" }) as HTMLInputElement).value).toBe("a b");
  });

  it("leaves Space to a focused button", async () => {
    const toggle = vi.fn();
    const onClick = vi.fn();
    render(
      <SpaceListener toggle={toggle}>
        <button type="button" onClick={onClick}>
          Got it
        </button>
      </SpaceListener>,
    );

    screen.getByRole("button", { name: "Got it" }).focus();
    await userEvent.keyboard(" ");

    expect(toggle).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("leaves Space to a textarea, an editable region, a combobox and a listbox", async () => {
    const toggle = vi.fn();
    render(
      <SpaceListener toggle={toggle}>
        <textarea aria-label="Notes" />
        <div contentEditable suppressContentEditableWarning aria-label="Editor" tabIndex={0}>
          <span>text</span>
        </div>
        <div role="combobox" aria-expanded="false" aria-controls="subjects" aria-label="Subject" tabIndex={0} />
        <div role="listbox" id="subjects" aria-label="Subjects" tabIndex={0} />
      </SpaceListener>,
    );

    for (const target of [
      screen.getByRole("textbox", { name: "Notes" }),
      screen.getByText("text"),
      screen.getByRole("combobox", { name: "Subject" }),
      screen.getByRole("listbox", { name: "Subjects" }),
    ]) {
      target.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    }

    expect(toggle).not.toHaveBeenCalled();
  });

  it("ignores Space while a dialog is open", async () => {
    const toggle = vi.fn();
    render(
      <SpaceListener toggle={toggle}>
        <dialog open aria-label="Doubt" />
      </SpaceListener>,
    );

    await userEvent.keyboard(" ");

    expect(toggle).not.toHaveBeenCalled();
  });

  it("stops listening when unmounted", async () => {
    const toggle = vi.fn();
    const { unmount } = render(<SpaceListener toggle={toggle} />);

    unmount();
    await userEvent.keyboard(" ");

    expect(toggle).not.toHaveBeenCalled();
  });
});
