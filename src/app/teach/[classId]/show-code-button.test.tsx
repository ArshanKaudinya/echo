// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ShowCodeButton } from "./show-code-button";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);

describe("ShowCodeButton", () => {
  it("shows the class its code belongs to, the code and the join link on the projector sheet", async () => {
    const user = userEvent.setup();
    render(<ShowCodeButton code="3XAM8H" classLabel="Science · Class 7-B" />);

    await user.click(screen.getByRole("button", { name: "Show to class" }));

    const sheet = screen.getByRole("dialog", { name: "Join Science · Class 7-B" });
    expect(sheet.textContent).toContain("3XAM8H");
    expect(sheet.textContent).toContain(`${location.origin}/join?code=3XAM8H`);
  });
});
