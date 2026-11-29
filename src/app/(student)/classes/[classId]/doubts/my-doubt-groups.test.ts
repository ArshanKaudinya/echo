import { describe, expect, it } from "vitest";
import type { MyQuestionListItem } from "@/contracts/student";
import { groupMyDoubts } from "./my-doubt-groups";

function question(id: string, status: MyQuestionListItem["status"]): MyQuestionListItem {
  return {
    id,
    lectureId: "00000000-0000-4000-8000-000000000001",
    lectureTitle: "Nutrition in Plants",
    text: `Question ${id}`,
    contextLine: null,
    citedLine: null,
    answer: "",
    status,
    sharedWithClass: false,
    createdAt: "2026-11-20T10:00:00.000Z",
  };
}

describe("groupMyDoubts", () => {
  it("orders groups as in class, answered, then done", () => {
    const groups = groupMyDoubts([question("a", "resolved"), question("b", "answered"), question("c", "unclear")]);

    expect(groups.map(({ group, questions }) => [group, questions.map(({ id }) => id)])).toEqual([
      ["inClass", ["c"]],
      ["answered", ["b"]],
      ["done", ["a"]],
    ]);
  });

  it("puts understood and taken-up-in-class doubts together in done, keeping their order", () => {
    const groups = groupMyDoubts([question("a", "cleared"), question("b", "resolved"), question("c", "cleared")]);

    expect(groups).toEqual([
      { group: "done", questions: [question("a", "cleared"), question("b", "resolved"), question("c", "cleared")] },
    ]);
  });

  it("leaves out empty groups", () => {
    expect(groupMyDoubts([question("a", "answered")]).map(({ group }) => group)).toEqual(["answered"]);
  });

  it("returns no groups when there are no doubts", () => {
    expect(groupMyDoubts([])).toEqual([]);
  });
});
