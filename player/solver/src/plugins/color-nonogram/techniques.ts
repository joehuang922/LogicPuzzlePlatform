import { CellValues, Step, Technique } from "../../types";
import { ColorNonogramCanon, EMPTY_BIT, allLines, isSettled, propagate, trial, valueOf, valuesIn } from "./model";
import { ColorNonogramBoard, toClient } from "./board";

// Color Nonogram hint ladder, easiest first. The line rungs are Nonogram's; colors add
// "crossing colors", where a row and a column each leave a cell several values but share
// only one. Steps carry the cells they settle as client marks (a color, or -1 for a cross)
// and take the player's marks as correct.

type Deduction = { cell: number; mask: number };

/** The line with the most deductions among those `accept` keeps, or -1. */
function bestLine(board: ColorNonogramBoard, accept: (l: number, deduced: Deduction[]) => boolean): number {
  let best = -1;
  let bestCount = 0;
  for (let l = 0; l < board.lineCount; l++) {
    const deduced = board.deductions(l);
    if (deduced.length > bestCount && accept(l, deduced)) {
      best = l;
      bestCount = deduced.length;
    }
  }
  return best;
}

function lineStep(board: ColorNonogramBoard, l: number, technique: string, depth: number, explanation: string): Step {
  const deduced = board.deductions(l);
  return {
    technique,
    focusCells: deduced.map((d) => d.cell),
    focusLines: [board.focusLine(l)],
    placements: deduced.map((d) => ({ cell: d.cell, value: toClient(valueOf(d.mask)) })),
    explanation,
    depth,
  };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const paints = (deduced: Deduction[]) => deduced.some((d) => d.mask !== EMPTY_BIT);
const cellLines = (board: ColorNonogramBoard, id: number) => [
  { axis: "row" as const, index: Math.floor(id / board.spec.cols) },
  { axis: "col" as const, index: id % board.spec.cols },
];

const inconsistent = (depth: number): Step => ({
  technique: "inconsistent-marks",
  focusCells: [],
  explanation:
    "Your marks can't all be right: the rows and columns run into a contradiction whatever " +
    "comes next. Undo back to a point you trust, or check your work.",
  depth,
});

/** Depth 0: a line whose marks can't fit its clue. */
const lineContradiction: Technique<ColorNonogramBoard> = {
  name: "line-contradiction",
  depth: 0,
  apply(board) {
    for (let l = 0; l < board.lineCount; l++) {
      if (board.line(l)) continue;
      return {
        technique: "line-contradiction",
        focusCells: [],
        focusLines: [board.focusLine(l)],
        explanation: `${board.lineLabel(l)} can't be completed as marked — one of its marks is wrong.`,
        depth: 0,
      };
    }
    return null;
  },
};

/** Depth 1: a line with only one arrangement left. */
const lineComplete: Technique<ColorNonogramBoard> = {
  name: "line-complete",
  depth: 1,
  apply(board) {
    const l = bestLine(board, (line, deduced) => deduced.length === board.unknownCount(line) && paints(deduced));
    if (l < 0) return null;
    return lineStep(
      board, l, "line-complete", 1,
      `${board.lineLabel(l)} has only one arrangement that fits the cells marked so far — it can be finished.`
    );
  },
};

/** Depth 2: every arrangement of a line agrees on some painted cells. */
const lineOverlap: Technique<ColorNonogramBoard> = {
  name: "line-overlap",
  depth: 2,
  apply(board) {
    const l = bestLine(board, (_, deduced) => paints(deduced));
    if (l < 0) return null;
    return lineStep(
      board, l, "line-overlap", 2,
      `Look at ${board.lineLabel(l)}: every way its blocks fit the cells marked so far agrees on ` +
        `${plural(board.deductions(l).length, "more cell")}. Blocks of different colors may touch.`
    );
  },
};

/** Depth 3: cells no block of the line can reach. */
const lineEmpties: Technique<ColorNonogramBoard> = {
  name: "line-empties",
  depth: 3,
  apply(board) {
    const l = bestLine(board, () => true);
    if (l < 0) return null;
    const n = board.deductions(l).length;
    return lineStep(
      board, l, "line-empties", 3,
      n === board.unknownCount(l)
        ? `${board.lineLabel(l)} already has all its blocks — the rest of it can be crossed out.`
        : `In ${board.lineLabel(l)}, ${plural(n, "cell")} can't be reached by any block — they can be crossed out.`
    );
  },
};

/** Depth 4: a cell where what the row allows and what the column allows share one value. */
const crossingColors: Technique<ColorNonogramBoard> = {
  name: "crossing-colors",
  depth: 4,
  apply(board) {
    const { rows, cols } = board.spec;
    const list = (mask: number) => valuesIn(mask).map((v) => board.valueLabel(v)).join(" or ");
    for (let id = 0; id < board.state.length; id++) {
      if (isSettled(board.state[id])) continue;
      const r = Math.floor(id / cols);
      const c = id % cols;
      const byRow = board.line(r)?.masks[c];
      const byCol = board.line(rows + c)?.masks[r];
      if (byRow === undefined || byCol === undefined) continue;
      const both = byRow & byCol;
      if (both !== 0 && !isSettled(both)) continue;
      const reason =
        `At ${board.cellLabel(id)}, the row only allows ${list(byRow)} and the column only allows ${list(byCol)}`;
      if (both === 0) {
        return {
          technique: "inconsistent-marks",
          focusCells: [id],
          focusLines: cellLines(board, id),
          explanation: `${reason}. They have nothing in common, so a mark in that row or column is wrong.`,
          depth: 4,
        };
      }
      return {
        technique: "crossing-colors",
        focusCells: [id],
        focusLines: cellLines(board, id),
        placements: [{ cell: id, value: toClient(valueOf(both)) }],
        explanation: `${reason}, so it must be ${board.valueLabel(valueOf(both))}.`,
        depth: 4,
      };
    }
    return null;
  },
};

/**
 * Depth 5: every value but one for a cell runs into a contradiction once its row and
 * column (and the lines they touch) are followed.
 */
const twoLines: Technique<ColorNonogramBoard> = {
  name: "two-lines",
  depth: 5,
  apply(board) {
    const state = board.state.slice();
    if (!propagate(state, board.spec, allLines(board.spec))) return inconsistent(5);
    const open = [...state.keys()].filter((id) => !isSettled(board.state[id]));
    let id = open.find((i) => isSettled(state[i])) ?? -1;
    let value = id < 0 ? -1 : valueOf(state[id]);
    for (let k = 0; id < 0 && k < open.length; k++) {
      const left = valuesIn(state[open[k]]).filter((v) => trial(state, board.spec, open[k], v) !== null);
      if (left.length === 0) return inconsistent(5);
      if (left.length === 1) {
        id = open[k];
        value = left[0];
      }
    }
    if (id < 0) return null;
    return {
      technique: "two-lines",
      focusCells: [id],
      focusLines: cellLines(board, id),
      placements: [{ cell: id, value: toClient(value) }],
      explanation:
        `No single line settles a cell now. Look at ${board.cellLabel(id)}: suppose it is anything but ` +
        `${board.valueLabel(value)}, and following its row and column leads to a contradiction, ` +
        `so it must be ${board.valueLabel(value)}.`,
      depth: 5,
    };
  },
};

export const COLOR_NONOGRAM_TECHNIQUES: Technique<ColorNonogramBoard>[] = [
  lineContradiction,
  lineComplete,
  lineOverlap,
  lineEmpties,
  crossingColors,
  twoLines,
];

/** The "give up" fallback: the first unmarked cell, from the stored solution. */
export function revealStep(canon: ColorNonogramCanon, values: CellValues, solution: number[][] | null): Step | null {
  if (!solution) return null;
  const board = ColorNonogramBoard.build(canon, values);
  const { cols } = board.spec;
  for (let id = 0; id < board.state.length; id++) {
    const want = solution[Math.floor(id / cols)]?.[id % cols];
    if (isSettled(board.state[id]) || want === undefined) continue;
    return {
      technique: "reveal",
      focusCells: [id],
      focusLines: cellLines(board, id),
      placements: [{ cell: id, value: toClient(want) }],
      explanation:
        `No simple next step was found, so here's one cell from the solution: ` +
        `${board.cellLabel(id)} is ${board.valueLabel(want)}.`,
      depth: 6,
    };
  }
  return null;
}
