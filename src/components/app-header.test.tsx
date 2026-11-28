// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AppHeader } from "./app-header";

afterEach(cleanup);

describe("AppHeader", () => {
  it("links the Echo brand home, named as the way home", () => {
    render(<AppHeader language="en" homeHref="/classes" account={<button type="button">Account</button>} />);

    const home = screen.getByRole("link", { name: "Echo, home" });
    expect(home.getAttribute("href")).toBe("/classes");
    expect(home.textContent).toBe("Echo");
  });

  it("names the home link in Hindi for a Hindi viewer", () => {
    render(<AppHeader language="hi" homeHref="/classes" account={<button type="button">अकाउंट</button>} />);

    expect(screen.getByRole("link", { name: "Echo, होम" })).toBeDefined();
  });

  it("puts the class switcher after the brand and the tabs before the account, all in one banner", () => {
    render(
      <AppHeader
        language="en"
        homeHref="/teach"
        classSwitcher={<button type="button">Class 7-B</button>}
        tabs={<nav aria-label="Class sections" />}
        account={<button type="button">Account</button>}
      />,
    );

    const banner = screen.getByRole("banner");
    const order = [
      screen.getByRole("link", { name: "Echo, home" }),
      screen.getByRole("button", { name: "Class 7-B" }),
      screen.getByRole("navigation", { name: "Class sections" }),
      screen.getByRole("button", { name: "Account" }),
    ];
    for (const element of order) expect(banner.contains(element)).toBe(true);
    for (let index = 1; index < order.length; index++) {
      const previous = order[index - 1]!;
      expect(previous.compareDocumentPosition(order[index]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("renders only the brand and account outside a class", () => {
    render(<AppHeader language="en" homeHref="/teach" account={<button type="button">Account</button>} />);

    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });
});
