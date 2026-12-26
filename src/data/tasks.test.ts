import { describe, expect, it } from "vitest";
import { isCounted, sumProgress, type Progress } from "./tasks";

describe("installed count on tasks", () => {
  const p = new Map<string, Progress>([["a", { installed: 1, last: null }], ["b", { installed: 22, last: null }]]);
  it("adds the tasks up; a task with no meters yet counts as 0", () => {
    expect(sumProgress([{ id: "a", target: 20 }, { id: "b", target: 20 }, { id: "c", target: 5 }], p)).toEqual({ installed: 23, target: 45 });
    expect(sumProgress([], p)).toEqual({ installed: 0, target: 0 });
  });
  it("only tasks given to a supervisor are counted", () => {
    expect((["waiting", "assigned", "in_progress", "done", "cancelled"] as const).filter((status) => isCounted({ status }))).toEqual(["assigned", "in_progress", "done"]);
  });
});
