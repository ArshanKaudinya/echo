// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { RouteError } from "./route-error";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("RouteError", () => {
  it("tries the screen again when the viewer asks", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const user = userEvent.setup();
    const retry = vi.fn();
    render(<RouteError error={new Error("database down")} retry={retry} homeHref="/classes" />);

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });

  it("links back to the viewer's classes", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<RouteError error={new Error("database down")} retry={vi.fn()} homeHref="/teach" />);

    expect(screen.getByRole("link", { name: "Back to your classes" }).getAttribute("href")).toBe("/teach");
  });

  it("logs the error to the console", () => {
    const logError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const error = new Error("database down");
    render(<RouteError error={error} retry={vi.fn()} homeHref="/classes" />);

    expect(logError).toHaveBeenCalledWith(error);
  });

  it("speaks the viewer's language", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <I18nProvider language="hi">
        <RouteError error={new Error("database down")} retry={vi.fn()} homeHref="/classes" />
      </I18nProvider>,
    );

    expect(screen.getByRole("heading", { name: "कुछ गड़बड़ हो गई" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "फिर से कोशिश करें" })).toBeTruthy();
  });
});
