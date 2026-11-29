// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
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
          storage: { active: "local", warning: null },
          adapters: { speechToText: "configured", languageModel: "configured", embeddings: "configured" },
          session: { secret: "configured" },
        }}
      />,
    );

    expect(container.innerHTML).toBe("");
  });

  it("lists what needs attention and what still works", () => {
    render(
      <StatusBanner
        health={{
          ok: false,
          database: { status: "connected", host: "db", schema: "current" },
          storage: { active: "local", warning: null },
          adapters: { speechToText: "key_not_set", languageModel: "configured", embeddings: "configured" },
          session: { secret: "configured" },
        }}
      />,
    );

    const banner = screen.getByRole("complementary", { name: "System status" });
    expect(screen.getByRole("listitem").textContent).toBe("Speech-to-text: key not set");
    expect(banner.textContent).toContain("Working: Database (connected to db)");
  });
});
