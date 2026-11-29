// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { RecordLectureLink } from "./record-lecture-link";

const segments = vi.hoisted(() => ({ current: [] as string[] }));
vi.mock("next/navigation", () => ({ useSelectedLayoutSegments: () => segments.current }));

afterEach(cleanup);

function renderLink() {
  return render(
    <I18nProvider language="en">
      <RecordLectureLink classId="c1" />
    </I18nProvider>,
  );
}

describe("RecordLectureLink", () => {
  it("links to this class's recorder from the class page", () => {
    segments.current = [];
    renderLink();

    expect(screen.getByRole("link", { name: "Record a lecture" }).getAttribute("href")).toBe("/teach/c1/record");
  });

  it("shows a short visible Record label for phones while keeping the full name for screen readers", () => {
    segments.current = [];
    renderLink();

    const link = screen.getByRole("link", { name: "Record a lecture" });
    expect(within(link).getByText("Record", { exact: true })).toBeDefined();
  });

  it("stays on a lecture page, so the next lecture is one tap away", () => {
    segments.current = ["lectures", "l9"];
    renderLink();

    expect(screen.getByRole("link", { name: "Record a lecture" })).toBeDefined();
  });

  it("is gone on the recorder itself", () => {
    segments.current = ["record"];
    renderLink();

    expect(screen.queryByRole("link")).toBeNull();
  });
});
