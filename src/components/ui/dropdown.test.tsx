// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dropdown } from "./dropdown";

afterEach(cleanup);

type Subject = "all" | "maths" | "science" | "social";

const subjects: { value: Subject; label: string }[] = [
  { value: "all", label: "All subjects" },
  { value: "maths", label: "Maths" },
  { value: "science", label: "Science" },
  { value: "social", label: "Social science" },
];

function SubjectPicker({ initial, onChange }: { initial: Subject; onChange?: (value: Subject) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Dropdown
        label="Subject"
        options={subjects}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
      <button type="button">Elsewhere</button>
    </>
  );
}

function activeOption() {
  const id = screen.getByRole("combobox").getAttribute("aria-activedescendant");
  return id ? document.getElementById(id) : null;
}

describe("Dropdown", () => {
  it("shows the selected label on a closed combobox named by its label", () => {
    render(<SubjectPicker initial="science" />);

    const trigger = screen.getByRole("combobox", { name: "Subject" });
    expect(trigger).toHaveProperty("textContent", "Science");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger.hasAttribute("aria-activedescendant")).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("opens and closes on click, with aria-controls pointing at the listbox", async () => {
    const user = userEvent.setup();
    render(<SubjectPicker initial="science" />);
    const trigger = screen.getByRole("combobox", { name: "Subject" });

    await user.click(trigger);

    const listbox = screen.getByRole("listbox", { name: "Subject" });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(listbox.id);

    await user.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("marks only the selected option aria-selected and starts on it", async () => {
    const user = userEvent.setup();
    render(<SubjectPicker initial="science" />);

    await user.click(screen.getByRole("combobox"));

    expect(screen.getByRole("option", { name: "Science" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("option", { name: "Maths" }).getAttribute("aria-selected")).toBe("false");
    expect(activeOption()).toBe(screen.getByRole("option", { name: "Science" }));
  });

  it.each(["{ArrowDown}", "{ArrowUp}", "{Enter}", " "])("opens with %s on the current value", async (key) => {
    const user = userEvent.setup();
    render(<SubjectPicker initial="maths" />);
    screen.getByRole("combobox").focus();

    await user.keyboard(key);

    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(activeOption()).toBe(screen.getByRole("option", { name: "Maths" }));
  });

  it("moves the active option with the arrows and jumps with Home and End, keeping focus on the trigger", async () => {
    const user = userEvent.setup();
    render(<SubjectPicker initial="all" />);
    const trigger = screen.getByRole("combobox");
    trigger.focus();

    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(activeOption()).toBe(screen.getByRole("option", { name: "Maths" }));

    await user.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    expect(activeOption()).toBe(screen.getByRole("option", { name: "Social science" }));

    await user.keyboard("{ArrowUp}");
    expect(activeOption()).toBe(screen.getByRole("option", { name: "Science" }));

    await user.keyboard("{Home}");
    expect(activeOption()).toBe(screen.getByRole("option", { name: "All subjects" }));

    await user.keyboard("{End}");
    expect(activeOption()).toBe(screen.getByRole("option", { name: "Social science" }));
    expect(document.activeElement).toBe(trigger);
  });

  it("jumps to an option by typing the start of its label", async () => {
    const user = userEvent.setup();
    render(<SubjectPicker initial="all" />);
    screen.getByRole("combobox").focus();

    await user.keyboard("so");

    expect(screen.getByRole("listbox")).toBeTruthy();
    expect(activeOption()).toBe(screen.getByRole("option", { name: "Social science" }));
  });

  it("picks the active option with Enter, closes and keeps focus on the trigger", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SubjectPicker initial="all" onChange={onChange} />);
    const trigger = screen.getByRole("combobox");
    trigger.focus();

    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(onChange).toHaveBeenCalledExactlyOnceWith("maths");
    expect(trigger.textContent).toBe("Maths");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("picks the active option with Space", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SubjectPicker initial="all" onChange={onChange} />);
    screen.getByRole("combobox").focus();

    await user.keyboard(" {End} ");

    expect(onChange).toHaveBeenCalledExactlyOnceWith("social");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes on Escape without changing the value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SubjectPicker initial="science" onChange={onChange} />);
    const trigger = screen.getByRole("combobox");
    trigger.focus();

    await user.keyboard("{ArrowDown}{ArrowDown}{Escape}");

    expect(onChange).not.toHaveBeenCalled();
    expect(trigger.textContent).toBe("Science");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("picks the active option on Tab and lets focus move on", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SubjectPicker initial="all" onChange={onChange} />);
    screen.getByRole("combobox").focus();

    await user.keyboard("{ArrowDown}{ArrowDown}");
    await user.tab();

    expect(onChange).toHaveBeenCalledExactlyOnceWith("maths");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Elsewhere" }));
  });

  it("picks an option on click and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SubjectPicker initial="all" onChange={onChange} />);
    const trigger = screen.getByRole("combobox");

    await user.click(trigger);
    await user.click(screen.getByRole("option", { name: "Science" }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith("science");
    expect(trigger.textContent).toBe("Science");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("does not report a change when the selected option is picked again", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SubjectPicker initial="maths" onChange={onChange} />);

    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("option", { name: "Maths" }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes on a pointer press outside and lets that press reach its target", async () => {
    const user = userEvent.setup();
    const onElsewhere = vi.fn();
    render(
      <>
        <Dropdown label="Subject" options={subjects} value="all" onChange={vi.fn()} />
        <button type="button" onClick={onElsewhere}>
          Elsewhere
        </button>
      </>,
    );

    await user.click(screen.getByRole("combobox"));
    await user.click(screen.getByRole("button", { name: "Elsewhere" }));

    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onElsewhere).toHaveBeenCalledOnce();
  });

  it("makes the hovered option the active one", async () => {
    const user = userEvent.setup();
    render(<SubjectPicker initial="all" />);

    await user.click(screen.getByRole("combobox"));
    await user.hover(screen.getByRole("option", { name: "Maths" }));

    expect(activeOption()).toBe(screen.getByRole("option", { name: "Maths" }));
  });

  it("shows the selection by highlight only, with no tick", async () => {
    const user = userEvent.setup();
    render(<SubjectPicker initial="science" />);

    await user.click(screen.getByRole("combobox"));

    expect(screen.getByRole("listbox").textContent).not.toMatch(/[✓✔√]/);
    expect(screen.getByRole("option", { name: "Science" }).textContent).toBe("Science");
  });

  it("puts a given id on the trigger", () => {
    render(<Dropdown id="class-picker" label="Class" options={subjects} value="all" onChange={vi.fn()} />);

    expect(screen.getByRole("combobox", { name: "Class" }).id).toBe("class-picker");
  });
});
