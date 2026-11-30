// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { UnbrokenLabel } from "./unbroken-label";

afterEach(cleanup);

describe("UnbrokenLabel", () => {
  it("keeps the class label together and each of its words unbroken", () => {
    render(
      <h1>
        <UnbrokenLabel
          text="Join Chemistry · Class 11-B"
          label="Chemistry · Class 11-B"
        />
      </h1>,
    );

    const heading = screen.getByRole("heading");
    expect(heading.textContent).toBe("Join Chemistry · Class 11-B");
    const label = heading.querySelector(".inline-block");
    expect(label?.textContent).toBe("Chemistry · Class 11-B");
    expect(
      [...label!.querySelectorAll(".whitespace-nowrap")].map(
        (word) => word.textContent,
      ),
    ).toEqual(["Chemistry", "·", "Class", "11-B"]);
  });

  it("keeps the label together where the Hindi sentence puts it first", () => {
    render(
      <h1>
        <UnbrokenLabel text="Class 11-B जॉइन करें" label="Class 11-B" />
      </h1>,
    );

    const heading = screen.getByRole("heading");
    expect(heading.textContent).toBe("Class 11-B जॉइन करें");
    expect(heading.querySelector(".inline-block")?.textContent).toBe(
      "Class 11-B",
    );
  });
});
