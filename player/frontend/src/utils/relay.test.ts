import { describe, expect, it } from "vitest";
import { relayLabelNotice } from "./relay";

describe("relayLabelNotice", () => {
  it("is null without labels", () => {
    expect(relayLabelNotice(undefined)).toBeNull();
    expect(relayLabelNotice([])).toBeNull();
  });

  it("lists the labels in board order, 1-based", () => {
    const notice = relayLabelNotice([
      { label: "A", r: 8, c: 0 },
      { label: "B", r: 5, c: 7 },
    ]);
    expect(notice).toContain("B at row 6, column 8; A at row 9, column 1");
  });
});

import { readFileSync } from "node:fs";
import { gate } from "@puzzle/solver";
import {
  ArrangedBoard,
  LinkInput,
  SolveFn,
  carriedFromGroup,
  cellDigit,
  labelProblems,
  linkRelay,
  questionNumber,
  relayDimensions,
  rolesFromOrder,
  suggestOrder,
  withCell,
} from "./relay";

// The sample relay (docs/relay): Q164 gives A to Q165, Q165 gives B to Q166, and
// Q166 gives C to a question in the next issue. Canons as parsed: label cells blank.
const canon = (n: number): { hints: number[][] } =>
  JSON.parse(readFileSync(new URL(`../../../../docs/relay/relay-${n}.canon.json`, import.meta.url), "utf8"));

const Q164: ArrangedBoard = { id: "q164", number: 164, labels: [{ label: "A", r: 8, c: 8 }] };
const Q165: ArrangedBoard = { id: "q165", number: 165, labels: [{ label: "B", r: 5, c: 7 }, { label: "A", r: 8, c: 0 }] };
const Q166: ArrangedBoard = { id: "q166", number: 166, labels: [{ label: "C", r: 5, c: 4 }, { label: "B", r: 6, c: 7 }] };

const solve: SolveFn = (type, c) => {
  const g = gate(type, c);
  return g && { verdict: g.verdict, solution: g.solution };
};

function inputs(order: ArrangedBoard[], canons: Record<string, unknown> = {}, carried?: Set<string>): LinkInput[] {
  const roles = rolesFromOrder(order, carried);
  return order.map((b, i) => ({
    id: b.id,
    puzzleType: 1,
    canon: canons[b.id] ?? canon(b.number!),
    labels: roles[i],
  }));
}

describe("questionNumber", () => {
  it("reads the number in a title", () => {
    expect(questionNumber("No. 164")).toBe(164);
    expect(questionNumber("Q165 (relay)")).toBe(165);
    expect(questionNumber("")).toBeNull();
    expect(questionNumber(null)).toBeNull();
  });
});

describe("suggestOrder", () => {
  it("follows the letters from the board with the earliest one", () => {
    expect(suggestOrder([Q166, Q164, Q165])).toEqual(["q164", "q165", "q166"]);
    // Without question numbers too.
    const bare = [Q165, Q166, Q164].map((b) => ({ ...b, number: null }));
    expect(suggestOrder(bare)).toEqual(["q164", "q165", "q166"]);
  });

  it("starts at the board taking a letter carried from the group being continued", () => {
    const next = { id: "q167", number: 167, labels: [{ label: "C", r: 0, c: 0 }, { label: "D", r: 1, c: 1 }] };
    const after = { id: "q168", number: 168, labels: [{ label: "D", r: 2, c: 2 }] };
    expect(suggestOrder([after, next], new Set(["C"]))).toEqual(["q167", "q168"]);
  });

  it("puts separate relays and unlabelled boards by question number", () => {
    const lone = { id: "q100", number: 100, labels: [] };
    const other = [
      { id: "q201", number: 201, labels: [{ label: "X", r: 0, c: 0 }] },
      { id: "q202", number: 202, labels: [{ label: "X", r: 1, c: 1 }] },
    ];
    expect(suggestOrder([other[1], Q165, lone, Q164, other[0]])).toEqual(["q100", "q164", "q165", "q201", "q202"]);
  });
});

describe("labelProblems", () => {
  const order = [Q164, Q165, Q166];

  it("lets the last board carry a letter out, as a warning", () => {
    expect(labelProblems(order)).toEqual([
      { boardId: "q166", blocking: false, message: "Label C on q166 (the last board) is carried to a question not in this batch" },
    ]);
  });

  it("blocks a letter whose other board is missing", () => {
    const problems = labelProblems([Q165, Q166]);
    expect(problems).toContainEqual({
      boardId: "q165",
      blocking: true,
      message: "Label A on q165 is on no other board: upload the board it pairs with, or add its label by hand",
    });
  });

  it("accepts a letter carried in from the group being continued", () => {
    expect(labelProblems([Q165, Q166], new Set(["A"])).filter((p) => p.blocking)).toEqual([]);
  });

  it("blocks three boards on a letter, doubled letters and cells, and unread letters", () => {
    const bad: ArrangedBoard[] = [
      Q164,
      { id: "x", labels: [{ label: "A", r: 0, c: 0 }, { label: "A", r: 1, c: 1 }, { label: "B", r: 0, c: 0 }, { label: "?", r: 3, c: 3 }] },
      { id: "y", labels: [{ label: "A", r: 2, c: 2 }, { label: "B", r: 4, c: 4 }] },
    ];
    const messages = labelProblems(bad).filter((p) => p.blocking).map((p) => p.message);
    expect(messages).toContain("x: label A twice");
    expect(messages).toContain("x: two labels on row 1, column 1");
    expect(messages).toContain("x: a label at row 4, column 4 has no letter; tap it to set one");
    expect(messages).toContain("Label A is on 3 boards; a label links two");
    expect(messages.some((m) => m.startsWith("Label B"))).toBe(false);
  });
});

describe("rolesFromOrder", () => {
  it("makes the earlier board of a pair give the letter", () => {
    const roles = rolesFromOrder([Q164, Q165, Q166]);
    expect(roles.map((ls) => ls.map((l) => `${l.label}:${l.role}`))).toEqual([["A:out"], ["B:out", "A:in"], ["C:out", "B:in"]]);
    expect(rolesFromOrder([Q165], new Set(["A"]))[0].find((l) => l.label === "A")!.role).toBe("in");
  });
});

describe("linkRelay", () => {
  it("carries A and B along the sample relay and solves every board", () => {
    const linked = linkRelay(inputs([Q164, Q165, Q166]), solve);
    expect(linked.map((b) => b.status)).toEqual(["solved", "solved", "solved"]);
    expect(linked.map((b) => b.digits)).toEqual([{ A: 1 }, { A: 1, B: 9 }, { B: 9, C: 6 }]);
    // The carried digits are givens of the boards taking them; the giving cells stay blank.
    expect(cellDigit(1, linked[1].canon, 8, 0)).toBe(1);
    expect(cellDigit(1, linked[2].canon, 6, 7)).toBe(9);
    expect(cellDigit(1, linked[0].canon, 8, 8)).toBe(0);
    expect(cellDigit(1, linked[1].canon, 5, 7)).toBe(0);
  });

  it("gives the same digits whatever order the boards are listed in", () => {
    const roles = rolesFromOrder([Q164, Q165, Q166]);
    const shuffled = [2, 0, 1].map((i) => ({ id: [Q164, Q165, Q166][i].id, puzzleType: 1, canon: canon([164, 165, 166][i]), labels: roles[i] }));
    expect(linkRelay(shuffled, solve).map((b) => b.digits)).toEqual([{ B: 9, C: 6 }, { A: 1 }, { A: 1, B: 9 }]);
  });

  it("leaves a board waiting for a digit no board gives", () => {
    // Q165 has two solutions without A; Q166 is unique alone.
    const linked = linkRelay(inputs([Q165, Q166], {}, new Set(["A"])), solve);
    expect(linked.map((b) => b.status)).toEqual(["waiting", "solved"]);
    expect(linked[0].message).toBe("needs A from an earlier board");
  });

  it("starts from a digit carried in by the group being continued", () => {
    const linked = linkRelay(inputs([Q165, Q166], {}, new Set(["A"])), solve, new Map([["A", 1]]));
    expect(linked.map((b) => b.status)).toEqual(["solved", "solved"]);
    expect(linked[1].digits).toEqual({ B: 9, C: 6 });
  });

  it("finds two unique boards that disagree on a label", () => {
    // Q166 (unique alone) with its B label put on a cell whose digit isn't Q165's 9.
    const c166 = canon(166);
    const alone = gate(1, c166)!.solution as { hints: number[][] };
    let cell = [0, 0];
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (c166.hints[r][c] === 0 && alone.hints[r][c] !== 9) cell = [r, c];
    const moved = { ...Q166, labels: [{ label: "C", r: 5, c: 4 }, { label: "B", r: cell[0], c: cell[1] }] };
    const linked = linkRelay(inputs([Q164, Q165, moved]), solve);
    expect(linked.map((b) => b.status)).toEqual(["solved", "conflict", "conflict"]);
    expect(linked[2].message).toBe(`label B is 9 on the board giving it but ${alone.hints[cell[0]][cell[1]]} here`);
  });

  it("finds the conflict whichever board is tried first", () => {
    const c166 = canon(166);
    const alone = gate(1, c166)!.solution as { hints: number[][] };
    let cell = [0, 0];
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) if (c166.hints[r][c] === 0 && alone.hints[r][c] !== 9) cell = [r, c];
    const moved = { ...Q166, labels: [{ label: "C", r: 5, c: 4 }, { label: "B", r: cell[0], c: cell[1] }] };
    const roles = rolesFromOrder([Q164, Q165, moved]);
    const listed = [2, 1, 0].map((i) => ({ id: [Q164, Q165, moved][i].id, puzzleType: 1, canon: canon([164, 165, 166][i]), labels: roles[i] }));
    expect(linkRelay(listed, solve).map((b) => b.status)).toEqual(["conflict", "conflict", "solved"]);
  });

  it("marks only the board the solver fails on", () => {
    const failing: SolveFn = (type, c) => {
      if ((c as { hints: number[][] }).hints[8][0] === 1) throw new Error("boom");
      return solve(type, c);
    };
    const linked = linkRelay(inputs([Q164, Q165, Q166]), failing);
    expect(linked.map((b) => b.status)).toEqual(["solved", "unknown", "solved"]);
    expect(linked[1].message).toBe("the solver failed on this board: boom");
  });

  it("reports a board with no solution", () => {
    const clash = canon(164);
    const row = clash.hints[0];
    const given = row.findIndex((v) => v > 0);
    const other = row.findIndex((v, i) => v > 0 && i !== given);
    row[other] = row[given]; // the same digit twice in a row
    const linked = linkRelay(inputs([Q164, Q165, Q166], { q164: clash }), solve);
    expect(linked[0].status).toBe("none");
    expect(linked[1].status).toBe("waiting");
  });
});

describe("cells and sizes", () => {
  const grid = (v: number) => Array.from({ length: 9 }, () => Array(9).fill(v));

  it("writes a combo cell into every subboard covering it", () => {
    const combo = { subboards: [{ x: 0, y: 0, hints: grid(0) }, { x: 2, y: 2, hints: grid(0) }] };
    const set = withCell(2, combo, 7, 7, 4);
    expect(set.subboards[0].hints[7][7]).toBe(4);
    expect(set.subboards[1].hints[1][1]).toBe(4);
    expect(combo.subboards[0].hints[7][7]).toBe(0); // a copy
    expect(cellDigit(2, set, 7, 7)).toBe(4);
    expect(relayDimensions(2, combo)).toEqual({ width: 15, height: 15 });
    expect(relayDimensions(1, { hints: grid(0) })).toEqual({ width: 9, height: 9 });
  });
});

describe("carriedFromGroup", () => {
  it("hands on the untaken out labels with their saved digits", () => {
    const solved = gate(1, withCell(1, canon(166), 6, 7, 9))!.solution;
    const members = [
      { puzzleId: "p165", labels: [{ label: "A", r: 8, c: 0, role: "in" as const }, { label: "B", r: 5, c: 7, role: "out" as const }] },
      { puzzleId: "p166", labels: [{ label: "B", r: 6, c: 7, role: "in" as const }, { label: "C", r: 5, c: 4, role: "out" as const }] },
    ];
    const { carried, used } = carriedFromGroup(members, [
      { id: "p165", title: "Q165", puzzleType: 1, solutionRepr: null },
      { id: "p166", title: "Q166", puzzleType: 1, solutionRepr: solved },
    ]);
    expect(carried).toEqual([{ label: "C", digit: 6, fromId: "p166", fromTitle: "Q166" }]);
    expect([...used].sort()).toEqual(["A", "B", "C"]);
  });

  it("has no digit for a puzzle without a saved solution", () => {
    const { carried } = carriedFromGroup(
      [{ puzzleId: "p", labels: [{ label: "D", r: 0, c: 0, role: "out" }] }],
      [{ id: "p", missing: true }],
    );
    expect(carried).toEqual([{ label: "D", digit: null, fromId: "p", fromTitle: "p" }]);
  });
});
