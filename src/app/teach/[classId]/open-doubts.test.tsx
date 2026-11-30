// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { getMessages } from "@/i18n/messages";
import { OpenDoubts } from "./open-doubts";

afterEach(cleanup);

const CLASS_ID = "c1";
const COPY = getMessages("en");

describe("OpenDoubts", () => {
  it("links each doubt to its lecture and its moment to that line in the transcript", () => {
    render(
      <OpenDoubts
        classId={CLASS_ID}
        copy={COPY}
        doubts={[
          {
            id: "d1",
            text: "Why do leaves need stomata?",
            voteCount: 4,
            line: { id: "line-7", startMs: 90_000, text: "Leaves have tiny pores called stomata." },
            lectureId: "l1",
            lectureTitle: "Nutrition in Plants",
            teacherReply: null,
          },
        ]}
      />,
    );

    const row = screen.getByRole("listitem");
    expect(
      within(row).getByRole("link", { name: "Why do leaves need stomata? 4 votes · Nutrition in Plants" }).getAttribute("href"),
    ).toBe("/teach/c1/lectures/l1");
    expect(
      within(row).getByRole("link", { name: "1:30 Leaves have tiny pores called stomata." }).getAttribute("href"),
    ).toBe("/teach/c1/lectures/l1?view=transcript&line=line-7");
  });

  it("marks a doubt already replied to in Echo, which still waits to be discussed in class", () => {
    render(
      <OpenDoubts
        classId={CLASS_ID}
        copy={COPY}
        doubts={[
          {
            id: "d1",
            text: "Why do leaves need stomata?",
            voteCount: 4,
            line: null,
            lectureId: "l1",
            lectureTitle: "Nutrition in Plants",
            teacherReply: { text: "To let gases in and out.", repliedAt: "2026-11-21T10:00:00.000Z" },
          },
          {
            id: "d2",
            text: "What is a stoma?",
            voteCount: 1,
            line: null,
            lectureId: "l1",
            lectureTitle: "Nutrition in Plants",
            teacherReply: null,
          },
        ]}
      />,
    );

    const [replied, open] = screen.getAllByRole("listitem");
    expect(within(replied!).getByText("Replied in Echo")).toBeDefined();
    expect(within(open!).queryByText("Replied in Echo")).toBeNull();
  });

  it("tells apart two identical doubts asked about different lines", () => {
    render(
      <OpenDoubts
        classId={CLASS_ID}
        copy={COPY}
        doubts={[
          {
            id: "d1",
            text: "Explain this simply",
            voteCount: 2,
            line: { id: "line-pores", startMs: 40_000, text: "Leaves have tiny pores called stomata." },
            lectureId: "l1",
            lectureTitle: "Nutrition in Plants",
            teacherReply: null,
          },
          {
            id: "d2",
            text: "Explain this simply",
            voteCount: 2,
            line: { id: "line-sun", startMs: 754_000, text: "Chlorophyll traps sunlight to make food." },
            lectureId: "l1",
            lectureTitle: "Nutrition in Plants",
            teacherReply: null,
          },
        ]}
      />,
    );

    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Explain this simply2 votes · Nutrition in Plants0:40 Leaves have tiny pores called stomata.",
      "Explain this simply2 votes · Nutrition in Plants12:34 Chlorophyll traps sunlight to make food.",
    ]);
  });

  it("links a doubt whose line is gone only to its lecture", () => {
    render(
      <OpenDoubts
        classId={CLASS_ID}
        copy={COPY}
        doubts={[
          {
            id: "d1",
            text: "What is a black hole?",
            voteCount: 1,
            line: null,
            lectureId: "l1",
            lectureTitle: "Nutrition in Plants",
            teacherReply: null,
          },
        ]}
      />,
    );

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/teach/c1/lectures/l1"]);
  });
});
