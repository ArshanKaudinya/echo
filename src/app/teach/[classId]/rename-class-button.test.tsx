// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { RenameClassButton } from "./rename-class-button";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

afterEach(() => {
  cleanup();
  refresh.mockReset();
});

const classId = "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d";

function renderButton() {
  return render(
    <ToastProvider>
      <RenameClassButton classId={classId} name="Class 7-B" subject="Science" />
    </ToastProvider>,
  );
}

describe("RenameClassButton", () => {
  it("saves the new name, clears a blank subject and refreshes the page", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async () =>
      Response.json({
        class: { id: classId, name: "Class 7-C", subject: null, code: "3XAM8H", teacherName: "Ms. Verma" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderButton();

    await user.click(screen.getByRole("button", { name: "Edit class name or subject" }));
    const name = screen.getByRole("textbox", { name: "Class name" });
    await user.clear(name);
    await user.type(name, " Class 7-C ");
    await user.clear(screen.getByRole("textbox", { name: "Subject (optional)" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(fetchMock).toHaveBeenCalledWith(
      `/api/classes/${classId}`,
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ name: "Class 7-C", subject: null }) }),
    );
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByRole("status").textContent).toBe("Class updated.");
    expect(screen.queryByRole("textbox", { name: "Class name" })).toBeNull();
  });

  it("refuses a name of only spaces without calling the server", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderButton();

    await user.click(screen.getByRole("button", { name: "Edit class name or subject" }));
    const name = screen.getByRole("textbox", { name: "Class name" });
    await user.clear(name);
    await user.type(name, "   ");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert").textContent).toBe(
      "Give the class a name of up to 80 characters and a subject of up to 40.",
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows why the server refused and keeps the form open", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: { code: "not_found", message: "That class doesn't exist." } }, { status: 404 })),
    );
    renderButton();

    await user.click(screen.getByRole("button", { name: "Edit class name or subject" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect((await screen.findByRole("alert")).textContent).toBe("That class doesn't exist.");
    expect(screen.getByRole("textbox", { name: "Class name" })).toBeDefined();
    expect(refresh).not.toHaveBeenCalled();
  });
});
