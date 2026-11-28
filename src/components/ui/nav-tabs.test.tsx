// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BottomNav, TopTabs } from "./nav-tabs";

afterEach(cleanup);

describe("TopTabs", () => {
  it("links each tab and marks only the active one as the current page", () => {
    render(
      <TopTabs
        label="Main"
        gap="student"
        items={[
          { href: "/lectures", label: "Lectures", active: false },
          { href: "/doubts", label: "My doubts", active: true },
          { href: "/settings", label: "Settings", active: false },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav).toBeDefined();
    expect(screen.getByRole("link", { name: "My doubts" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "My doubts" }).getAttribute("href")).toBe("/doubts");
    expect(screen.getByRole("link", { name: "Lectures" }).hasAttribute("aria-current")).toBe(false);
    expect(screen.getByRole("link", { name: "Settings" }).hasAttribute("aria-current")).toBe(false);
  });
});

describe("BottomNav", () => {
  it("links each tab and marks only the active one as the current page", () => {
    render(
      <BottomNav
        label="Teacher"
        items={[
          { href: "/teach/c1", label: "Lectures", active: false },
          { href: "/teach/c1/record", label: "Record", active: true },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Teacher" });
    expect(nav).toBeDefined();
    expect(screen.getByRole("link", { name: "Record" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Lectures" }).hasAttribute("aria-current")).toBe(false);
    expect(screen.getByRole("link", { name: "Lectures" }).getAttribute("href")).toBe("/teach/c1");
  });
});
