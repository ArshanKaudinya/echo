// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CreateClassForm } from "./create-class-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

afterEach(cleanup);
beforeEach(() => push.mockReset());

describe("CreateClassForm", () => {
  it("creates the class without a subject when it is left blank, then opens it", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json(
        {
          class: {
            id: "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d",
            name: "Class 7-B",
            subject: null,
            code: "3XAM8H",
            teacherName: "Ms. Verma",
          },
        },
        { status: 201 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<CreateClassForm />);

    await userEvent.type(screen.getByRole("textbox", { name: "Class name" }), "  Class 7-B ");
    await userEvent.click(screen.getByRole("button", { name: "Create class" }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/classes",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Class 7-B", subject: null }) }),
    );
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/teach/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d"));
  });

  it("shows why the class could not be created", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "invalid_request", message: "Give the class a name." } }, { status: 400 }),
      ),
    );
    render(<CreateClassForm />);

    await userEvent.type(screen.getByRole("textbox", { name: "Class name" }), "Class 7-B");
    await userEvent.type(screen.getByRole("textbox", { name: "Subject (optional)" }), "Science");
    await userEvent.click(screen.getByRole("button", { name: "Create class" }));

    expect((await screen.findByRole("alert")).textContent).toBe("Give the class a name.");
    expect(push).not.toHaveBeenCalled();
  });
});
