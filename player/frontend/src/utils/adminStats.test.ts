import { describe, expect, it } from "vitest";
import { computeAdminStats } from "./adminStats";
import type { Collection, PuzzleType } from "../api/client";

const type = (id: number, puzzleCount: unknown, incubating: unknown = false) =>
  ({ id, name: `T${id}`, jpLabel: `t${id}`, rule: "", puzzleCount, incubating }) as PuzzleType;
const coll = (id: number, puzzleCount: unknown, sealed: unknown = false) =>
  ({ id, name: `C${id}`, publisher: null, publishAt: null, coverSrc: null, puzzleCount, sealed }) as Collection;

describe("computeAdminStats", () => {
  it("counts questions, types and collections", () => {
    const s = computeAdminStats(
      [type(1, 10), type(2, 30), type(3, 0, 1), type(4, "20"), type(5, 5)],
      [coll(1, 40), coll(2, "15", 1), coll(3, 0, true), coll(4, 0)],
      10,
      { big: 7, giant: 2 }
    );
    expect(s.questionCount).toBe(65);
    expect(s.typeCount).toBe(5);
    expect(s.typesWithQuestions).toBe(4);
    expect(s.incubatingTypeCount).toBe(1);
    expect(s.collectionCount).toBe(4);
    expect(s.sealedCollectionCount).toBe(2);
    expect(s.sealedQuestionCount).toBe(15);
    expect(s.emptyCollectionCount).toBe(2);
    expect(s.uncollectedCount).toBe(10);
    expect(s.sizeCounts).toEqual({ big: 7, giant: 2 });
  });

  it("ranks the top three types by count, ties by id", () => {
    const s = computeAdminStats([type(7, 5), type(2, 9), type(3, 5), type(4, 1)], []);
    expect(s.topTypes.map((t) => [t.type.id, t.count])).toEqual([[2, 9], [3, 5], [7, 5]]);
    expect(s.topTypes[0].share).toBeCloseTo(9 / 20);
  });

  it("leaves out types with no questions and handles an empty platform", () => {
    const s = computeAdminStats([type(1, 0), type(2, 0)], []);
    expect(s.questionCount).toBe(0);
    expect(s.topTypes).toEqual([]);
    expect(s.sizeCounts).toBeNull();
    expect(s.sealedCollectionCount).toBe(0);
  });
});
