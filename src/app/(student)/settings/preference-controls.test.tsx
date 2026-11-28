// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { PreferenceControls } from "./preference-controls";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("PreferenceControls", () => {
  it("shows the saved preferences as checked options", () => {
    render(
      <I18nProvider language="en">
        <PreferenceControls
          preferences={{
            appLanguage: "hi",
            answerLanguage: "hinglish",
            textSize: "L",
          }}
        />
      </I18nProvider>,
    );

    const appLanguage = within(
      screen.getByRole("group", { name: "App language" }),
    );
    expect(appLanguage.getByRole("radio", { name: "हिंदी" })).toHaveProperty(
      "checked",
      true,
    );
    expect(screen.getByRole("radio", { name: "Hinglish" })).toHaveProperty(
      "checked",
      true,
    );
    expect(screen.getByRole("radio", { name: "Large" })).toHaveProperty(
      "checked",
      true,
    );
  });

  it("saves a change at once and refreshes the app", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(200, {
          preferences: {
            appLanguage: "hi",
            answerLanguage: "en",
            textSize: "M",
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <I18nProvider language="en">
        <PreferenceControls
          preferences={{
            appLanguage: "en",
            answerLanguage: "en",
            textSize: "M",
          }}
        />
      </I18nProvider>,
    );

    await userEvent.click(
      within(screen.getByRole("group", { name: "App language" })).getByRole(
        "radio",
        { name: "हिंदी" },
      ),
    );

    await vi.waitFor(() => expect(router.refresh).toHaveBeenCalledOnce());
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/me/preferences",
      expect.objectContaining({
        method: "PATCH",
        body: '{"appLanguage":"hi"}',
      }),
    );
  });

  it("goes back to the saved value and says so when saving fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );
    render(
      <I18nProvider language="en">
        <PreferenceControls
          preferences={{
            appLanguage: "en",
            answerLanguage: "en",
            textSize: "M",
          }}
        />
      </I18nProvider>,
    );

    await userEvent.click(screen.getByRole("radio", { name: "Small" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Couldn't save that setting. Check your connection and try again.",
    );
    expect(screen.getByRole("radio", { name: "Medium" })).toHaveProperty(
      "checked",
      true,
    );
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("marks the Hindi language options as Hindi text", () => {
    render(
      <I18nProvider language="en">
        <PreferenceControls
          preferences={{
            appLanguage: "en",
            answerLanguage: "en",
            textSize: "M",
          }}
        />
      </I18nProvider>,
    );

    for (const label of screen.getAllByText("हिंदी")) {
      expect(label.closest("[lang]")?.getAttribute("lang")).toBe("hi");
    }
  });
});
