// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { LectureActionsMenu } from "./lecture-actions-menu";

const refresh = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(cleanup);
beforeEach(() => {
  refresh.mockReset();
  push.mockReset();
});

const CLASS_ID = "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d";
const LECTURE_ID = "5f0c7c1e-1d2a-4c8e-9a51-0d6c1f9f6a01";

function menuItemNames(): string[] {
  return within(screen.getByRole("menu")).getAllByRole("menuitem").map((item) => item.textContent ?? "");
}

describe("LectureActionsMenu", () => {
  it("offers Rename, Copy student link and Unshare on a shared lecture", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "published" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));

    expect(menuItemNames()).toEqual(["Rename", "Copy student link", "Unshare"]);
  });

  it("offers Rename and Discard on a draft", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "draft" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));

    expect(menuItemNames()).toEqual(["Rename", "Discard"]);
  });

  it("offers only Rename while recording", async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "recording" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));

    expect(menuItemNames()).toEqual(["Rename"]);
  });

  it("asks the owner to rename when Rename is chosen", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "draft" }} onRename={onRename} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));

    expect(onRename).toHaveBeenCalledOnce();
  });

  it("copies the students' link to the lecture and says so", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "published" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Copy student link" }));

    expect(writeText).toHaveBeenCalledWith(`${location.origin}/classes/${CLASS_ID}/lectures/${LECTURE_ID}`);
    expect(await screen.findByText("Student link copied.", { selector: '[role="status"]' })).toBeDefined();
  });

  it("unshares only after the teacher confirms, then refreshes", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      Response.json({
        lecture: {
          id: LECTURE_ID,
          classId: CLASS_ID,
          topic: "Nutrition in Plants",
          status: "draft",
          startedAt: "2026-11-10T04:30:00.000Z",
          endedAt: "2026-11-10T05:12:00.000Z",
          publishedAt: null,
          glossaryBuiltAt: null,
          segmentCount: 84,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "published" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Unshare" }));

    const dialog = screen.getByRole("dialog", { name: "Unshare this lecture?" });
    expect(within(dialog).getByText("Students won't see it until you share it again. Their doubts are kept.")).toBeDefined();
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Unshare" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/unpublish`, { method: "POST" });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("keeps the lecture shared when the teacher backs out of unsharing", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "published" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Unshare" }));
    await user.click(screen.getByRole("button", { name: "Keep it shared" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server's message when unsharing fails, and keeps the sheet open", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "not_found", message: "That lecture doesn't exist." } }, { status: 404 }),
      ),
    );
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "published" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Unshare" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Unshare" }));

    expect((await screen.findByRole("alert")).textContent).toBe("That lecture doesn't exist.");
    expect(screen.getByRole("dialog", { name: "Unshare this lecture?" })).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("discards a draft after the teacher confirms, then goes back to the class", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <LectureActionsMenu lecture={{ id: LECTURE_ID, classId: CLASS_ID, status: "draft" }} onRename={() => {}} />
      </ToastProvider>,
    );

    await user.click(screen.getByRole("button", { name: "Lecture actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Discard" }));
    const dialog = screen.getByRole("dialog", { name: "Discard this draft?" });
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Discard draft" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}`, { method: "DELETE" });
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith(`/teach/${CLASS_ID}`));
    expect(screen.getByText("Draft discarded.", { selector: '[role="status"]' })).toBeDefined();
  });
});
