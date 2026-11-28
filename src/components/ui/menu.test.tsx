// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MenuButton, type MenuItem } from "./menu";

afterEach(cleanup);

function renderMenu(items: MenuItem[], header?: string) {
  return render(
    <>
      <MenuButton label="Account, Ms. Verma" trigger="MV" items={items} header={header} />
      <button type="button">Elsewhere</button>
    </>,
  );
}

const threeActions = (onSelect = vi.fn()): MenuItem[] => [
  { kind: "action", label: "Profile", onSelect },
  { kind: "action", label: "Help", onSelect },
  { kind: "action", label: "Sign out", onSelect },
];

function trigger() {
  return screen.getByRole("button", { name: "Account, Ms. Verma" });
}

describe("MenuButton", () => {
  it("is a closed menu button named by its label", () => {
    renderMenu(threeActions());

    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens on click with focus on the first item, named after the trigger", async () => {
    const user = userEvent.setup();
    renderMenu(threeActions());

    await user.click(trigger());

    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("menu", { name: "Account, Ms. Verma" })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Profile" }));
  });

  it.each(["{Enter}", " ", "{ArrowDown}"])("opens on %s with focus on the first item", async (key) => {
    const user = userEvent.setup();
    renderMenu(threeActions());
    trigger().focus();

    await user.keyboard(key);

    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Profile" }));
  });

  it("opens on ArrowUp with focus on the last item", async () => {
    const user = userEvent.setup();
    renderMenu(threeActions());
    trigger().focus();

    await user.keyboard("{ArrowUp}");

    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Sign out" }));
  });

  it("cycles with the arrows and jumps with Home and End, keeping one item in the tab order", async () => {
    const user = userEvent.setup();
    renderMenu(threeActions());
    trigger().focus();
    await user.keyboard("{ArrowDown}");

    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Sign out" }));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Profile" }));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Sign out" }));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Profile" }));

    const tabIndexes = screen.getAllByRole("menuitem").map((item) => item.getAttribute("tabindex"));
    expect(tabIndexes).toEqual(["0", "-1", "-1"]);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    renderMenu(threeActions());
    await user.click(trigger());

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it("closes on Tab and moves on past the trigger", async () => {
    const user = userEvent.setup();
    renderMenu(threeActions());
    await user.click(trigger());

    await user.tab();

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Elsewhere" }));
  });

  it("closes on a pointer down outside without selecting anything", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    renderMenu(threeActions(onSelect));
    await user.click(trigger());

    await user.click(screen.getByRole("button", { name: "Elsewhere" }));

    expect(screen.queryByRole("menu")).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("closes when the trigger is clicked again", async () => {
    const user = userEvent.setup();
    renderMenu(threeActions());
    await user.click(trigger());

    await user.click(trigger());

    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("runs an action picked by click, closes, and puts focus back on the trigger", async () => {
    const onSignOut = vi.fn();
    const user = userEvent.setup();
    renderMenu([
      { kind: "action", label: "Help", onSelect: vi.fn() },
      { kind: "action", label: "Sign out", onSelect: onSignOut },
    ]);
    await user.click(trigger());

    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it.each(["{Enter}", " "])("runs the focused action on %s", async (key) => {
    const onSignOut = vi.fn();
    const user = userEvent.setup();
    renderMenu([
      { kind: "action", label: "Help", onSelect: vi.fn() },
      { kind: "action", label: "Sign out", onSelect: onSignOut },
    ]);
    trigger().focus();
    await user.keyboard("{ArrowUp}");

    await user.keyboard(key);

    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("renders a link item as a menuitem link to its href", async () => {
    const user = userEvent.setup();
    renderMenu([
      { kind: "link", label: "Settings", href: "/settings" },
      { kind: "action", label: "Sign out", onSelect: vi.fn() },
    ]);

    await user.click(trigger());

    const settings = screen.getByRole("menuitem", { name: "Settings" });
    expect(settings.tagName).toBe("A");
    expect(settings.getAttribute("href")).toBe("/settings");
  });

  it("shows the header inside the open popup but outside the menu's items", async () => {
    const user = userEvent.setup();
    renderMenu(threeActions(), "Ms. Verma · Teacher");

    expect(screen.getByText("Ms. Verma · Teacher").closest("[hidden]")).not.toBeNull();
    await user.click(trigger());

    expect(screen.getByText("Ms. Verma · Teacher").closest("[hidden]")).toBeNull();
    expect(screen.getByRole("menu").contains(screen.getByText("Ms. Verma · Teacher"))).toBe(false);
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Profile", "Help", "Sign out"]);
  });
});
