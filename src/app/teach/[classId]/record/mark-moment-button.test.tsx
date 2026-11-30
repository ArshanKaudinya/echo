// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { MarkMomentButton } from "./mark-moment-button";

afterEach(cleanup);

const LECTURE_ID = "11111111-1111-4111-8111-111111111111";

describe("MarkMomentButton", () => {
  it("marks the moment the recording has reached, untitled, and says so", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      Response.json({ moment: { id: "22222222-2222-4222-8222-222222222222", atMs: 754_250, title: null } }, { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <MarkMomentButton lectureId={LECTURE_ID} elapsedMs={754_250} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Mark moment" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/moments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ atMs: 754_250, title: null }),
    });
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Moment marked");
  });

  it("says quietly when the moment couldn't be marked, and keeps recording undisturbed", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: { code: "internal", message: "Something went wrong." } }, { status: 500 })),
    );
    render(
      <ToastProvider>
        <MarkMomentButton lectureId={LECTURE_ID} elapsedMs={1_000} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Mark moment" }));

    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Couldn't mark that moment.");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
