// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { UnsharedLectureBanner } from "./unshared-lecture-banner";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(cleanup);
beforeEach(() => refresh.mockReset());

const LECTURE_ID = "5f0c7c1e-1d2a-4c8e-9a51-0d6c1f9f6a01";

function lectureReply(status: "draft" | "published") {
  return Response.json({
    lecture: {
      id: LECTURE_ID,
      classId: "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d",
      topic: "Nutrition in Plants",
      status,
      startedAt: "2026-11-10T04:30:00.000Z",
      endedAt: "2026-11-10T05:12:00.000Z",
      publishedAt: status === "published" ? "2026-11-10T06:00:00.000Z" : null,
      glossaryBuiltAt: null,
      segmentCount: 84,
    },
  });
}

describe("UnsharedLectureBanner", () => {
  it("shares a draft with the class, then says so and refreshes", async () => {
    const fetchMock = vi.fn(async () => lectureReply("published"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B" />
      </ToastProvider>,
    );

    expect(screen.getByText("Not shared yet. Only you can see this lecture.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/publish`, { method: "POST" });
    expect(await screen.findByRole("status")).toHaveProperty("textContent", "Shared with Class 7-B.");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("shows the server's message when the embeddings key is not set, and keeps the draft", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "key_not_set", message: "Embeddings key not set (GEMINI_API_KEY). It stays a draft." } },
          { status: 503 },
        ),
      ),
    );
    render(
      <ToastProvider>
        <UnsharedLectureBanner lectureId={LECTURE_ID} status="draft" classLabel="Class 7-B" />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Share with Class 7-B" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Embeddings key not set (GEMINI_API_KEY). It stays a draft.",
    );
    expect(refresh).not.toHaveBeenCalled();
  });

  it("finishes a recording that was left open", async () => {
    const fetchMock = vi.fn(async () => lectureReply("draft"));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ToastProvider>
        <UnsharedLectureBanner lectureId={LECTURE_ID} status="recording" classLabel="Class 7-B" />
      </ToastProvider>,
    );

    expect(screen.getByText("This recording was never finished.")).toBeDefined();
    await userEvent.click(screen.getByRole("button", { name: "Finish recording" }));

    expect(fetchMock).toHaveBeenCalledWith(`/api/lectures/${LECTURE_ID}/end`, { method: "POST" });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  });
});
