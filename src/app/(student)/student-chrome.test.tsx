// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/i18n-provider";
import { StudentChrome } from "./student-chrome";

const SCIENCE_ID = "5b0e7c1e-0000-4a5b-9c3d-0000000000a1";
const MATHS_ID = "5b0e7c1e-0000-4a5b-9c3d-0000000000a2";

const navigation = vi.hoisted(() => ({
  segments: [] as string[],
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSelectedLayoutSegments: () => navigation.segments,
  usePathname: () => `/${navigation.segments.join("/")}`,
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  navigation.push.mockReset();
});

const classes = [
  { id: SCIENCE_ID, name: "Class 7-B", subject: "Science" },
  { id: MATHS_ID, name: "Class 7-B Maths", subject: null },
];

describe("StudentChrome", () => {
  it("shows Echo, the class switcher, the section tabs and the account menu inside a class", () => {
    navigation.segments = ["classes", SCIENCE_ID];

    render(
      <StudentChrome language="en" studentName="Aarav Sharma" classes={classes}>
        <p>Page</p>
      </StudentChrome>,
    );

    expect(screen.getByRole("link", { name: "Echo, home" }).getAttribute("href")).toBe("/classes");
    expect(screen.getByRole("combobox", { name: "Class" }).textContent).toBe("Science");
    expect(screen.getByRole("button", { name: "Account, Aarav Sharma" })).toBeDefined();
    const [topNav, bottomNav] = screen.getAllByRole("navigation", { name: "Main" });
    expect(within(topNav!).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      `/classes/${SCIENCE_ID}`,
      `/classes/${SCIENCE_ID}/doubts`,
    ]);
    expect(within(bottomNav!).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Lectures",
      "My doubts",
      "Settings",
    ]);
    expect(within(topNav!).getByRole("link", { name: "Lectures" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("main").textContent).toBe("Page");
  });

  it("marks My doubts as the current tab in the doubts section", () => {
    navigation.segments = ["classes", SCIENCE_ID, "doubts"];

    render(
      <StudentChrome language="en" studentName="Aarav Sharma" classes={classes}>
        <p>Page</p>
      </StudentChrome>,
    );

    for (const nav of screen.getAllByRole("navigation", { name: "Main" })) {
      expect(within(nav).getByRole("link", { name: "My doubts" }).getAttribute("aria-current")).toBe("page");
      expect(within(nav).getByRole("link", { name: "Lectures" }).hasAttribute("aria-current")).toBe(false);
    }
  });

  it("drops the bottom nav inside an open lecture and keeps Lectures current", () => {
    navigation.segments = ["classes", SCIENCE_ID, "lectures", "5b0e7c1e-0000-4a5b-9c3d-0000000000b1"];

    render(
      <StudentChrome language="en" studentName="Aarav Sharma" classes={classes}>
        <p>Lecture</p>
      </StudentChrome>,
    );

    const navs = screen.getAllByRole("navigation", { name: "Main" });
    expect(navs).toHaveLength(1);
    expect(within(navs[0]!).getByRole("link", { name: "Lectures" }).getAttribute("aria-current")).toBe("page");
  });

  it("shows no switcher, tabs or bottom nav on home", () => {
    navigation.segments = ["classes"];

    render(
      <StudentChrome language="en" studentName="Aarav Sharma" classes={classes}>
        <p>Home</p>
      </StudentChrome>,
    );

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.getByRole("button", { name: "Account, Aarav Sharma" })).toBeDefined();
  });

  it("shows no switcher in a class the student hasn't joined", () => {
    navigation.segments = ["classes", "5b0e7c1e-0000-4a5b-9c3d-0000000000ff"];

    render(
      <StudentChrome language="en" studentName="Aarav Sharma" classes={classes}>
        <p>Not a member</p>
      </StudentChrome>,
    );

    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("switches class within the same section, labelling a class without a subject by its name", async () => {
    const user = userEvent.setup();
    navigation.segments = ["classes", SCIENCE_ID, "doubts"];

    render(
      <StudentChrome language="en" studentName="Aarav Sharma" classes={classes}>
        <p>Page</p>
      </StudentChrome>,
    );
    await user.click(screen.getByRole("combobox", { name: "Class" }));
    await user.click(screen.getByRole("option", { name: "Class 7-B Maths" }));

    expect(navigation.push).toHaveBeenCalledWith(`/classes/${MATHS_ID}/doubts`);
  });

  it("offers Join a class as the switcher's last option", async () => {
    const user = userEvent.setup();
    navigation.segments = ["classes", SCIENCE_ID];

    render(
      <StudentChrome language="en" studentName="Aarav Sharma" classes={classes}>
        <p>Page</p>
      </StudentChrome>,
    );
    await user.click(screen.getByRole("combobox", { name: "Class" }));
    const options = screen.getAllByRole("option");
    await user.click(options.at(-1)!);

    expect(options.map((option) => option.textContent)).toEqual(["Science", "Class 7-B Maths", "Join a class"]);
    expect(navigation.push).toHaveBeenCalledWith("/join");
  });

  it("uses Hindi labels when the app language is Hindi", () => {
    navigation.segments = ["classes", SCIENCE_ID];

    render(
      <I18nProvider language="hi">
        <StudentChrome language="hi" studentName="Priya" classes={classes}>
          <p>Page</p>
        </StudentChrome>
      </I18nProvider>,
    );

    expect(screen.getAllByRole("link", { name: "लेक्चर" })).toHaveLength(2);
    expect(screen.getByRole("link", { name: "सेटिंग्स" })).toBeDefined();
  });
});
