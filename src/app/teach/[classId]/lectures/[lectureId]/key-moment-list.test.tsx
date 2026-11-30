// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { KeyMoment } from "@/contracts/moments";
import { ToastProvider } from "@/components/ui/toast";
import { KeyMomentList } from "./key-moment-list";

const { callApi, refresh } = vi.hoisted(() => ({ callApi: vi.fn(), refresh: vi.fn() }));
vi.mock("@/app/call-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/call-api")>()),
  callApi,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const play = vi.fn(() => Promise.resolve());

beforeAll(() => {
  HTMLMediaElement.prototype.play = play;
  HTMLMediaElement.prototype.pause = () => {};
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const LECTURE_ID = "5f0c9e1a-2b3d-4c5e-8f60-718293a4b5c6";

function renderList(moments: KeyMoment[]) {
  return render(
    <ToastProvider>
      <KeyMomentList
        lectureId={LECTURE_ID}
        moments={moments}
        audio={[
          { segmentId: "s0", startMs: 0, endMs: 30_000, audioUrl: "/audio/part-0" },
          { segmentId: "s1", startMs: 30_000, endMs: 60_000, audioUrl: "/audio/part-1" },
        ]}
      />
    </ToastProvider>,
  );
}

describe("KeyMomentList", () => {
  it("lists moments in lecture order, asking for a title on the ones marked while recording", () => {
    renderList([
      { id: "m1", atMs: 12_000, title: "Why leaves are green" },
      { id: "m2", atMs: 83_000, title: null },
    ]);

    const rows = screen.getAllByRole("listitem");
    expect(within(rows[0]!).getByText("Why leaves are green")).toBeDefined();
    expect(within(rows[0]!).getByRole("button", { name: "Edit title" })).toBeDefined();
    expect(within(rows[1]!).getByText("Marked while recording at 1:23 — add a title")).toBeDefined();
    expect(within(rows[1]!).getByRole("button", { name: "Add a title" })).toBeDefined();
  });

  it("titles a moment marked while recording", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: true, data: { moment: { id: "m2", atMs: 83_000, title: "Stomata" } } });
    renderList([{ id: "m2", atMs: 83_000, title: null }]);

    await user.click(screen.getByRole("button", { name: "Add a title" }));
    await user.type(screen.getByRole("textbox", { name: "Title students see" }), "Stomata");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(callApi).toHaveBeenCalledWith(
      `/api/lectures/${LECTURE_ID}/moments/m2`,
      { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: "Stomata" }) },
      expect.anything(),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });

  it("shows the server's refusal when titling would make a fourth", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({
      ok: false,
      failure: { status: 409, code: "conflict", message: "A lecture can have at most 3 titled key moments. Delete one first." },
    });
    renderList([{ id: "m2", atMs: 83_000, title: null }]);

    await user.click(screen.getByRole("button", { name: "Add a title" }));
    await user.type(screen.getByRole("textbox", { name: "Title students see" }), "Stomata");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "A lecture can have at most 3 titled key moments. Delete one first.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says three titled moments is the most, and offers no title for an untitled fourth", () => {
    renderList([
      { id: "m1", atMs: 1_000, title: "Light" },
      { id: "m2", atMs: 2_000, title: "Water" },
      { id: "m3", atMs: 3_000, title: "Air" },
      { id: "m4", atMs: 4_000, title: null },
    ]);

    expect(
      screen.getByText("You have 3 titled key moments, the most students see. Delete one to add another."),
    ).toBeDefined();
    expect(within(screen.getAllByRole("listitem")[3]!).queryByRole("button", { name: "Add a title" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Edit title" })).toHaveLength(3);
  });

  it("deletes a moment and refreshes", async () => {
    const user = userEvent.setup();
    callApi.mockResolvedValueOnce({ ok: true, data: null });
    renderList([{ id: "m1", atMs: 12_000, title: "Light" }]);

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(callApi).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/moments/m1`, { method: "DELETE" }, expect.anything());
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(within(screen.getByRole("status")).getByText("Key moment deleted.")).toBeDefined();
  });

  it("plays a moment from its time", async () => {
    const user = userEvent.setup();
    renderList([{ id: "m1", atMs: 45_000, title: "Light" }]);

    await user.click(screen.getByRole("button", { name: "Listen from 0:45" }));

    const audio = play.mock.contexts[0] as unknown as HTMLAudioElement;
    expect(audio.src).toMatch(/\/audio\/part-1$/);
    expect(audio.currentTime).toBe(15);
  });

  it("explains how to add the first moment", () => {
    renderList([]);

    expect(screen.getByText(/^No key moments yet\. Students see up to 3 titled moments as “Start here”/)).toBeDefined();
  });
});
