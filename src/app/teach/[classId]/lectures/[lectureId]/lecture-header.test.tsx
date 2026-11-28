// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { LectureHeader } from "./lecture-header";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

afterEach(cleanup);
beforeEach(() => refresh.mockReset());

const CLASS_ID = "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d";
const LECTURE_ID = "5f0c7c1e-1d2a-4c8e-9a51-0d6c1f9f6a01";

function renamedReply(topic: string) {
  return Response.json({
    lecture: {
      id: LECTURE_ID,
      classId: CLASS_ID,
      topic,
      status: "published",
      startedAt: "2026-11-10T04:30:00.000Z",
      endedAt: "2026-11-10T05:12:00.000Z",
      publishedAt: "2026-11-10T06:00:00.000Z",
      glossaryBuiltAt: null,
      segmentCount: 84,
    },
  });
}

describe("LectureHeader", () => {
  it("shows the meta line, the title and the doubts asked", () => {
    render(
      <ToastProvider>
        <LectureHeader
          lecture={{ id: LECTURE_ID, classId: CLASS_ID, title: "Nutrition in Plants", status: "published", askCount: 12 }}
          meta="10 Nov · 42 min · 18 of 32 students listened"
        />
      </ToastProvider>,
    );

    expect(screen.getByText("10 Nov · 42 min · 18 of 32 students listened")).toBeDefined();
    expect(screen.getByRole("heading", { level: 1, name: "Nutrition in Plants" })).toBeDefined();
    expect(screen.getByText("Doubts asked:").textContent).toBe("Doubts asked: 12");
  });

  it("renames the lecture on Enter, refreshes, and puts focus back on the heading", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => renamedReply("How plants make food"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureHeader
          lecture={{ id: LECTURE_ID, classId: CLASS_ID, title: "Nutrition in Plants", status: "published", askCount: 12 }}
          meta="10 Nov · 42 min · 18 of 32 students listened"
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const field = screen.getByRole("textbox", { name: "Lecture title" });
    expect(document.activeElement).toBe(field);
    expect(field).toHaveProperty("value", "Nutrition in Plants");

    await user.clear(field);
    await user.type(field, "How plants make food{Enter}");

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic: "How plants make food" }),
    });
    const heading = await screen.findByRole("heading", { level: 1 });
    expect(refresh).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(heading);
  });

  it("saves with the Save button too", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => renamedReply("Photosynthesis"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureHeader
          lecture={{ id: LECTURE_ID, classId: CLASS_ID, title: "Nutrition in Plants", status: "draft", askCount: 0 }}
          meta="Draft · 4:05"
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(screen.getByRole("textbox", { name: "Lecture title" }));
    await user.type(screen.getByRole("textbox", { name: "Lecture title" }), "  Photosynthesis  ");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/lectures/${LECTURE_ID}`,
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ topic: "Photosynthesis" }) }),
    );
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("cancels on Escape without saving and puts focus back on the heading", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureHeader
          lecture={{ id: LECTURE_ID, classId: CLASS_ID, title: "Nutrition in Plants", status: "published", askCount: 12 }}
          meta="10 Nov · 42 min · 18 of 32 students listened"
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.keyboard("Plants and animals{Escape}");

    const heading = screen.getByRole("heading", { level: 1, name: "Nutrition in Plants" });
    expect(document.activeElement).toBe(heading);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cancels with the Cancel button", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureHeader
          lecture={{ id: LECTURE_ID, classId: CLASS_ID, title: "Nutrition in Plants", status: "recording", askCount: 0 }}
          meta="Recording… · 0:25"
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("heading", { level: 1, name: "Nutrition in Plants" })).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses an empty title without calling the server", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureHeader
          lecture={{ id: LECTURE_ID, classId: CLASS_ID, title: "Nutrition in Plants", status: "published", askCount: 12 }}
          meta="10 Nov · 42 min · 18 of 32 students listened"
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(screen.getByRole("textbox", { name: "Lecture title" }));
    await user.type(screen.getByRole("textbox", { name: "Lecture title" }), "   {Enter}");

    expect(screen.getByRole("alert").textContent).toBe("Give the lecture a title.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server's message when renaming fails, and keeps the form open", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "not_found", message: "That lecture doesn't exist." } }, { status: 404 }),
      ),
    );
    render(
      <ToastProvider>
        <LectureHeader
          lecture={{ id: LECTURE_ID, classId: CLASS_ID, title: "Nutrition in Plants", status: "published", askCount: 12 }}
          meta="10 Nov · 42 min · 18 of 32 students listened"
        />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    await user.clear(screen.getByRole("textbox", { name: "Lecture title" }));
    await user.type(screen.getByRole("textbox", { name: "Lecture title" }), "Plant nutrition{Enter}");

    expect((await screen.findByRole("alert")).textContent).toBe("That lecture doesn't exist.");
    expect(screen.getByRole("textbox", { name: "Lecture title" })).toHaveProperty("value", "Plant nutrition");
    expect(refresh).not.toHaveBeenCalled();
  });
});
