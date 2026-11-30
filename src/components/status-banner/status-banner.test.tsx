// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { StatusBanner } from "./status-banner";

afterEach(cleanup);

describe("StatusBanner", () => {
  it("renders nothing when everything is healthy", () => {
    const { container } = render(
      <StatusBanner
        health={{
          ok: true,
          database: { status: "connected", host: "db", schema: "current" },
          storage: { active: "local", warning: null , oldestQueuedDeletionSeconds: null },
          adapters: { speechToText: "configured", languageModel: "configured", embeddings: "configured" },
          session: { secret: "configured" },
        }}
      />,
    );

    expect(container.innerHTML).toBe("");
  });

  it("names what needs setup on one line and keeps the list behind Details", async () => {
    const user = userEvent.setup();
    render(
      <StatusBanner
        health={{
          ok: false,
          database: { status: "connected", host: "db", schema: "current" },
          storage: { active: "local", warning: null , oldestQueuedDeletionSeconds: null },
          adapters: { speechToText: "key_not_set", languageModel: "configured", embeddings: "key_not_set" },
          session: { secret: "configured" },
        }}
      />,
    );

    const banner = screen.getByRole("complementary", { name: "System status" });
    const summary = banner.querySelector("summary")!;
    expect(summary.textContent).toContain("Needs setup: Speech-to-text, Embeddings");
    expect(banner.querySelector("details")!.open).toBe(false);

    await user.click(summary);

    expect(banner.querySelector("details")!.open).toBe(true);
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Speech-to-text: key not set",
      "Embeddings: key not set",
    ]);
    expect(banner.textContent).toContain("Working: Database (connected to db)");
  });

  it("names the database when Echo can't reach it", () => {
    render(
      <StatusBanner
        health={{
          ok: false,
          database: { status: "down", host: "db", error: "connection refused" },
          storage: { active: "local", warning: null , oldestQueuedDeletionSeconds: null },
          adapters: { speechToText: "configured", languageModel: "configured", embeddings: "configured" },
          session: { secret: "configured" },
        }}
      />,
    );

    expect(screen.getByRole("complementary", { name: "System status" }).querySelector("summary")!.textContent).toContain(
      "Needs setup: Database",
    );
  });
});
