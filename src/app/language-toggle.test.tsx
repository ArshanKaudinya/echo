// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LanguageToggle } from "./language-toggle";

afterEach(cleanup);

describe("LanguageToggle", () => {
  it("marks the current language and links to the other one", () => {
    render(<LanguageToggle label="Language" current="en" names={{ en: "English", hi: "हिंदी" }} next={null} />);

    const nav = screen.getByRole("navigation", { name: "Language" });
    const english = screen.getByRole("link", { name: "English" });
    const hindi = screen.getByRole("link", { name: "हिंदी" });
    expect(nav.contains(hindi)).toBe(true);
    expect(english.getAttribute("aria-current")).toBe("true");
    expect(hindi.hasAttribute("aria-current")).toBe(false);
    expect(hindi.getAttribute("href")).toBe("/?lang=hi");
    expect(hindi.getAttribute("lang")).toBe("hi");
  });

  it("keeps a lecture link when switching language", () => {
    render(
      <LanguageToggle
        label="भाषा"
        current="hi"
        names={{ en: "English", hi: "हिंदी" }}
        next="/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d"
      />,
    );

    const href = new URL(screen.getByRole("link", { name: "English" }).getAttribute("href")!, "https://echo.example");
    expect(href.pathname).toBe("/");
    expect(href.searchParams.get("lang")).toBe("en");
    expect(href.searchParams.get("next")).toBe(
      "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
    );
  });
});
