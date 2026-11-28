// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { StudentChrome } from "./student-chrome";

const segments = vi.hoisted(() => ({ current: [] as string[] }));

vi.mock("next/navigation", () => ({ useSelectedLayoutSegments: () => segments.current }));

afterEach(cleanup);

describe("StudentChrome", () => {
  it("shows the classes, the student's name and the current tab", () => {
    segments.current = ["doubts"];

    render(
      <StudentChrome studentName="Aarav Sharma" classLabel="Class 7-B, Class 7-A" shortClassLabel="Class 7-B" defaultLectureId={null}>
        <p>Page</p>
      </StudentChrome>,
    );

    expect(screen.getByText("Class 7-B, Class 7-A")).toBeDefined();
    expect(screen.getByText("Aarav Sharma")).toBeDefined();
    expect(screen.getByRole("heading", { level: 1, name: "My doubts" })).toBeDefined();
    const [topNav, bottomNav] = screen.getAllByRole("navigation", { name: "Main" });
    for (const nav of [topNav!, bottomNav!]) {
      expect(within(nav).getByRole("link", { name: "My doubts" }).getAttribute("aria-current")).toBe("page");
      expect(within(nav).getByRole("link", { name: "Lectures" }).hasAttribute("aria-current")).toBe(false);
    }
    expect(screen.getByRole("main").textContent).toBe("Page");
  });

  it("keeps Lectures active and drops the phone header and bottom nav inside a lecture", () => {
    segments.current = ["lectures", "l1"];

    render(
      <StudentChrome studentName="Aarav Sharma" classLabel="Class 7-B" shortClassLabel="Class 7-B" defaultLectureId={null}>
        <p>Lecture</p>
      </StudentChrome>,
    );

    const navs = screen.getAllByRole("navigation", { name: "Main" });
    expect(navs).toHaveLength(1);
    expect(within(navs[0]!).getByRole("link", { name: "Lectures" }).getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  });

  it("points the top nav's Lectures tab at the default lecture and the bottom nav's at the list", () => {
    segments.current = ["doubts"];

    render(
      <StudentChrome
        studentName="Aarav Sharma"
        classLabel="Class 7-B"
        shortClassLabel="Class 7-B"
        defaultLectureId="5b0e7c1e-0000-4a5b-9c3d-0000000000a1"
      >
        <p>Page</p>
      </StudentChrome>,
    );

    const [topNav, bottomNav] = screen.getAllByRole("navigation", { name: "Main" });
    expect(within(topNav!).getByRole("link", { name: "Lectures" }).getAttribute("href")).toBe(
      "/lectures/5b0e7c1e-0000-4a5b-9c3d-0000000000a1",
    );
    expect(within(bottomNav!).getByRole("link", { name: "Lectures" }).getAttribute("href")).toBe("/lectures");
  });

  it("points both Lectures tabs at the list when there is no lecture yet", () => {
    segments.current = ["lectures"];

    render(
      <StudentChrome studentName="Aarav Sharma" classLabel="Class 7-B" shortClassLabel="Class 7-B" defaultLectureId={null}>
        <p>Page</p>
      </StudentChrome>,
    );

    for (const link of screen.getAllByRole("link", { name: "Lectures" })) {
      expect(link.getAttribute("href")).toBe("/lectures");
      expect(link.getAttribute("aria-current")).toBe("page");
    }
  });

  it("uses Hindi labels when the app language is Hindi", () => {
    segments.current = ["settings"];

    render(
      <I18nProvider language="hi">
        <StudentChrome studentName="Priya" classLabel="Class 7-B" shortClassLabel="Class 7-B" defaultLectureId={null}>
          <p>Page</p>
        </StudentChrome>
      </I18nProvider>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "सेटिंग्स" })).toBeDefined();
    expect(screen.getAllByRole("link", { name: "लेक्चर" })).toHaveLength(2);
  });
});
