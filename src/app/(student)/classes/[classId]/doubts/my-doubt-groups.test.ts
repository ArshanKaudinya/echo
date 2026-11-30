import { describe, expect, it } from "vitest";
import type { MyQuestionListItem } from "@/contracts/student";
import { groupMyDoubts } from "./my-doubt-groups";

function question(id: string, status: MyQuestionListItem["status"], sharedWithClass: boolean): MyQuestionListItem {
  return {
    id,
    lectureId: "00000000-0000-4000-8000-000000000001",
    lectureTitle: "Nutrition in Plants",
    followUpOf: null,
    text: `Question ${id}`,
    contextLine: null,
    citedLine: null,
    answer: "",
    abstainReason: "no_match",
    status,
    sharedWithClass,
    teacherReply: null,
    createdAt: "2026-11-20T10:00:00.000Z",
  };
}

describe("groupMyDoubts", () => {
  it("orders groups as in class, still unclear, answered, then done", () => {
    const groups = groupMyDoubts([
      question("a", "resolved", false),
      question("b", "answered", false),
      question("c", "unclear", false),
      question("d", "unclear", true),
    ]);

    expect(groups.map(({ group, questions }) => [group, questions.map(({ id }) => id)])).toEqual([
      ["inClass", ["d"]],
      ["stillUnclear", ["c"]],
      ["answered", ["b"]],
      ["done", ["a"]],
    ]);
  });

  it("keeps a still-unclear doubt out of class doubts until it is shared", () => {
    const groups = groupMyDoubts([question("a", "unclear", false)]);

    expect(groups.map(({ group }) => group)).toEqual(["stillUnclear"]);
  });

  it("puts a shared question that was never rated in class doubts", () => {
    const groups = groupMyDoubts([question("a", "answered", true)]);

    expect(groups.map(({ group }) => group)).toEqual(["inClass"]);
  });

  it("puts understood and taken-up-in-class doubts together in done, keeping their order", () => {
    const groups = groupMyDoubts([
      question("a", "cleared", true),
      question("b", "resolved", false),
      question("c", "cleared", true),
    ]);

    expect(groups).toEqual([
      {
        group: "done",
        questions: [question("a", "cleared", true), question("b", "resolved", false), question("c", "cleared", true)],
      },
    ]);
  });

  it("leaves out empty groups", () => {
    expect(groupMyDoubts([question("a", "answered", false)]).map(({ group }) => group)).toEqual(["answered"]);
  });

  it("returns no groups when there are no doubts", () => {
    expect(groupMyDoubts([])).toEqual([]);
  });

  it("keeps a doubt the teacher replied to in class", () => {
    const replied = {
      ...question("a", "unclear", true),
      teacherReply: { text: "Count the moles on each side.", repliedAt: "2026-11-21T09:00:00.000Z" },
    };

    expect(groupMyDoubts([replied])).toEqual([{ group: "inClass", questions: [replied] }]);
  });

  it("keeps a replied doubt in class even after the teacher took it up", () => {
    const repliedAndTakenUp = {
      ...question("a", "cleared", true),
      teacherReply: { text: "Count the moles on each side.", repliedAt: "2026-11-21T09:00:00.000Z" },
    };

    expect(groupMyDoubts([repliedAndTakenUp, question("b", "cleared", true)])).toEqual([
      { group: "inClass", questions: [repliedAndTakenUp] },
      { group: "done", questions: [question("b", "cleared", true)] },
    ]);
  });
});
