// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TextSizePicker } from "./text-size-picker";

afterEach(cleanup);

describe("TextSizePicker", () => {
  it("names each option from optionLabels inside a group named by the legend", () => {
    render(
      <TextSizePicker
        legend="Text size"
        optionLabels={{ S: "Small", M: "Medium", L: "Large" }}
        value="M"
        onChange={() => {}}
      />,
    );

    const group = screen.getByRole("group", { name: "Text size" });
    expect(group).toBeDefined();
    expect(screen.getAllByRole("radio")).toEqual([
      screen.getByRole("radio", { name: "Small" }),
      screen.getByRole("radio", { name: "Medium" }),
      screen.getByRole("radio", { name: "Large" }),
    ]);
    expect(screen.getByRole("radio", { name: "Medium" })).toHaveProperty("checked", true);
  });

  it("calls onChange with the picked size", async () => {
    const onChange = vi.fn();
    render(
      <TextSizePicker
        legend="पढ़ने का आकार"
        optionLabels={{ S: "छोटा", M: "मध्यम", L: "बड़ा" }}
        value="M"
        onChange={onChange}
      />,
    );

    await userEvent.click(screen.getByRole("radio", { name: "बड़ा" }));

    expect(onChange).toHaveBeenCalledWith("L");
  });
});
