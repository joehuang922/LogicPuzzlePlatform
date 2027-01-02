import { describe, expect, it } from "vitest";
import { PuzzleDefinition } from "../types/puzzle";
import { registeredPuzzleTypes } from "@puzzle/solver";
import { checkedPuzzleTypes, matchesSolution } from "./solutionCheck";

function puzzle(puzzleType: number, canonRepr: Record<string, unknown>, solutionRepr: unknown): PuzzleDefinition {
  return {
    id: "p",
    puzzleType,
    puzzleTypeName: "",
    puzzleTypeJpLabel: "",
    title: null,
    author: null,
    difficulty: 1,
    width: null,
    height: null,
    canonRepr,
    srcCollectionName: null,
    srcCollectionCoverSrc: null,
    solutionRepr: solutionRepr as Record<string, unknown> | null,
  };
}

/** A valid filled 9x9 sudoku, shifted by `shift` columns' worth of pattern. */
const sudokuGrid = (shift = 0) =>
  Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => ((3 * r + Math.floor(r / 3) + c + shift) % 9) + 1));

describe("matchesSolution", () => {
  it("is null without a stored solution or for a type with no check", () => {
    expect(matchesSolution(puzzle(1, { hints: [] }, null), {})).toBeNull();
    expect(matchesSolution(puzzle(3, {}, { cells: [] }), {})).toBeNull();
  });

  it("is null when the solution's shape doesn't fit the puzzle", () => {
    expect(matchesSolution(puzzle(1, {}, { hints: [[1, 2]] }), {})).toBeNull();
    expect(matchesSolution(puzzle(6, { rowClues: [[1]], colClues: [[1], [0]] }, { cells: [[1]] }), {})).toBeNull();
  });

  it("sudoku: digits must match, notes are ignored, the string form parses", () => {
    const sol = sudokuGrid();
    const p = puzzle(1, { hints: [] }, JSON.stringify({ hints: sol }));
    expect(matchesSolution(p, {})).toBe(true);
    expect(matchesSolution(p, { "3,1": sol[1][3], "n:0,0:5": 1 })).toBe(true);
    expect(matchesSolution(p, { "3,1": (sol[1][3] % 9) + 1 })).toBe(false);
    expect(matchesSolution(p, { "3,1": 0 })).toBe(true); // a cleared cell is no mark
  });

  it("sudoku: a 16x16 checks digits up to 16 against its 16x16 solution", () => {
    const sol = Array.from({ length: 16 }, (_, r) => Array.from({ length: 16 }, (_, c) => ((4 * (r % 4) + Math.floor(r / 4) + c) % 16) + 1));
    const p = puzzle(1, { room_width: 4, room_height: 4, hints: [] }, { hints: sol });
    expect(matchesSolution(p, { "15,15": sol[15][15] })).toBe(true);
    expect(matchesSolution(p, { "15,15": (sol[15][15] % 16) + 1 })).toBe(false);
    // A 9x9 solution doesn't fit a 16x16 canon.
    expect(matchesSolution(puzzle(1, { room_width: 4, room_height: 4, hints: [] }, { hints: sudokuGrid() }), {})).toBeNull();
  });

  it("unequal sudoku: digits must match the stored 9x9", () => {
    const sol = sudokuGrid();
    const p = puzzle(29, { hints: [], right: [], down: [] }, { hints: sol });
    expect(matchesSolution(p, { "4,7": sol[7][4], "n:0,0:5": 1 })).toBe(true);
    expect(matchesSolution(p, { "4,7": (sol[7][4] % 9) + 1 })).toBe(false);
    expect(matchesSolution(puzzle(29, { hints: [] }, { grid: sol }), {})).toBeNull();
  });

  it("unequal sudoku: a 6x6 mini checks against its 6x6 solution", () => {
    const sol = [
      [4, 2, 5, 3, 6, 1],
      [2, 4, 6, 1, 3, 5],
      [3, 1, 4, 5, 2, 6],
      [6, 3, 1, 2, 5, 4],
      [5, 6, 2, 4, 1, 3],
      [1, 5, 3, 6, 4, 2],
    ];
    const hints = sol.map((row) => row.map(() => 0));
    const p = puzzle(29, { boxes: false, hints, right: [], down: [] }, { hints: sol });
    expect(matchesSolution(p, { "5,5": 2 })).toBe(true);
    expect(matchesSolution(p, { "5,5": 3 })).toBe(false);
    // A 9x9 solution doesn't fit a 6x6 canon.
    expect(matchesSolution(puzzle(29, { boxes: false, hints, right: [], down: [] }, { hints: sudokuGrid() }), {})).toBeNull();
  });

  it("zigzag sudoku: digits must match the stored 9x9", () => {
    const sol = sudokuGrid();
    const p = puzzle(52, { hints: [], edges: { h: [], v: [] } }, { hints: sol });
    expect(matchesSolution(p, { "4,7": sol[7][4], "n:0,0:5": 1 })).toBe(true);
    expect(matchesSolution(p, { "4,7": (sol[7][4] % 9) + 1 })).toBe(false);
  });

  it("diagonal sudoku: digits must match the stored 9x9", () => {
    const sol = sudokuGrid();
    const p = puzzle(63, { hints: [] }, { hints: sol });
    expect(matchesSolution(p, { "2,2": sol[2][2], "n:0,0:5": 1 })).toBe(true);
    expect(matchesSolution(p, { "2,2": (sol[2][2] % 9) + 1 })).toBe(false);
  });

  it("joint sudoku: digits must match the stored N x N", () => {
    const sol = [
      [2, 5, 3, 7, 4, 6, 1],
      [4, 3, 7, 6, 1, 5, 2],
      [5, 1, 2, 4, 7, 3, 6],
      [1, 7, 6, 3, 5, 2, 4],
      [3, 2, 4, 1, 6, 7, 5],
      [7, 6, 1, 5, 2, 4, 3],
      [6, 4, 5, 2, 3, 1, 7],
    ];
    const hints = sol.map((row) => row.map(() => 0));
    const p = puzzle(64, { hints, right: [], down: [] }, { hints: sol });
    expect(matchesSolution(p, { "6,6": 7, "n:0,0:5": 1 })).toBe(true);
    expect(matchesSolution(p, { "6,6": 6 })).toBe(false);
  });

  it("combo sudoku: a global cell is checked against the board covering it", () => {
    // Boards at (0,0) and (2,2) sharing one room, both cut from one global pattern so
    // the shared cells agree (the check compares digits; it doesn't re-validate).
    const global = (c: number, r: number) => ((3 * r + Math.floor(r / 3) + c) % 9) + 1;
    const board = (x: number, y: number) => ({
      x,
      y,
      answers: Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => global(3 * x + c, 3 * y + r))),
    });
    const canon = { subboards: [{ x: 0, y: 0 }, { x: 2, y: 2 }] };
    const p = puzzle(2, canon, { subboards: [board(0, 0), board(2, 2)] });
    expect(matchesSolution(p, { "14,14": global(14, 14), "7,7": global(7, 7) })).toBe(true);
    expect(matchesSolution(p, { "14,14": (global(14, 14) % 9) + 1 })).toBe(false);
    // A solution whose boards don't match the canon's is no check.
    expect(matchesSolution(puzzle(2, canon, { subboards: [board(0, 0)] }), {})).toBeNull();
  });

  it("kakuro: digits on white cells", () => {
    const p = puzzle(12, { cells: [[{}, {}], [{}, {}]] }, { values: [[0, 0], [0, 7]] });
    expect(matchesSolution(p, { "1,1": 7 })).toBe(true);
    expect(matchesSolution(p, { "1,1": 8 })).toBe(false);
  });

  it("irregular nonogram: Nonogram's check on the board's bounding box", () => {
    const canon = { width: 4, height: 3, cells: [[1, 1, 0, 0], [1, 1, 1, 1], [1, 1, 1, 1]], rowClues: [], colClues: [] };
    const p = puzzle(45, canon, { cells: [[0, 1, 0, 0], [0, 0, 0, 1], [1, 1, 1, 1]] });
    expect(matchesSolution(p, {})).toBe(true);
    expect(matchesSolution(p, { "1,0": 1, "0,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "0,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "3,1": 2 })).toBe(false);
    expect(matchesSolution(puzzle(45, canon, { cells: [[0]] }), {})).toBeNull();
  });

  it("zebra rope: a shade must be shaded there, a mark must be unshaded", () => {
    const canon = { width: 3, height: 3, ropes: [], circles: [] };
    const p = puzzle(36, canon, { states: [[1, 1, 1], [1, 0, 1], [0, 0, 1]] });
    expect(matchesSolution(p, { "0,0": 1, "1,1": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "2,2": 2 })).toBe(false);
    expect(matchesSolution(puzzle(36, canon, { states: [[0]] }), {})).toBeNull();
  });

  it("color nonogram: a color must match, a cross must be empty", () => {
    const run = (count: number, color: number) => [{ count, color }];
    const canon = { palette: ["red", "blue"], rowClues: [run(1, 1), run(1, 2)], colClues: [run(1, 1), run(1, 2)] };
    const p = puzzle(71, canon, { cells: [[1, 0], [0, 2]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": -1, "1,1": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,0": -1 })).toBe(false);
    expect(matchesSolution(puzzle(71, canon, { cells: [[0]] }), {})).toBeNull();
  });

  it("nonogram: a fill must be filled there, a cross must be empty", () => {
    const p = puzzle(6, { rowClues: [[1], [1]], colClues: [[1], [1]] }, { cells: [[1, 0], [0, 1]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,0": 2 })).toBe(false);
  });

  it("LITS: shaded cells and marked-unshaded cells", () => {
    // 2 rows x 3 cols: h is 1 x 3, v is 2 x 2.
    const canon = { grids: { h: [[0, 0, 0]], v: [[0, 0], [0, 0]] } };
    const p = puzzle(15, canon, { shaded: [[1, 1, 0], [0, 1, 1]] });
    expect(matchesSolution(p, { "c:1,0": 1, "c:2,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "c:2,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "c:0,0": 2 })).toBe(false);
  });

  it("masyu: every drawn line must be on the solution's loop", () => {
    // 3x3 ring: h is 3x2, v is 2x3.
    const edges = { h: [[1, 1], [0, 0], [1, 1]], v: [[1, 0, 1], [1, 0, 1]] };
    const p = puzzle(7, { cells: [[2, 0, 2], [0, 0, 0], [0, 0, 0]] }, { edges });
    expect(matchesSolution(p, { "h:0,1": 1, "v:1,2": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "v:0,1": 1 })).toBe(false);
    // Slitherlink-sized grids (one more row/col) don't fit a masyu canon.
    expect(matchesSolution(puzzle(7, { cells: [[0, 0], [0, 0]] }, { edges }), {})).toBeNull();
  });

  it("slalom: every drawn line must be on the stored trail", () => {
    // 3x3 ring around the centre wall.
    const trail = { h: [[1, 1], [0, 0], [1, 1]], v: [[1, 0, 1], [1, 0, 1]] };
    const canon = { cells: [[0, 0, 0], [0, 1, 0], [0, 0, 0]], start: { row: 0, col: 0 }, gateCount: 1, gates: [] };
    const p = puzzle(10, canon, { trail });
    expect(matchesSolution(p, { "h:0,1": 1, "v:1,2": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:1,0": 1 })).toBe(false);
    expect(matchesSolution(puzzle(10, canon, { edges: trail }), {})).toBeNull();
  });

  it("shakashaka: triangles must match, dots must be empty in the stored solution", () => {
    const cells = [[-1, -1], [-1, -1]];
    const p = puzzle(11, { cells }, { states: [[1, 2], [3, 0]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": 2, "1,1": 5, "0,1": 0 })).toBe(true);
    expect(matchesSolution(p, { "0,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 5 })).toBe(false);
    expect(matchesSolution(puzzle(11, { cells }, { answer: [] }), {})).toBeNull();
  });

  it("tile paint: shaded cells on, marked cells off the stored shading", () => {
    const clue = { right: null, down: 1 };
    const canon = { cells: [[null, clue], [null, null]], grids: { h: [[0, 1]], v: [[1], [0]] } };
    const p = puzzle(40, canon, { states: [[1, 0], [1, 1]] });
    expect(matchesSolution(p, { "0,1": 1, "1,1": 1, "0,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
    expect(matchesSolution(puzzle(40, canon, { shaded: [[1, 0], [1, 1]] }), {})).toBeNull();
  });

  it("double choco: placed borders must be room borders of the solution", () => {
    const canon = { cells: [[[0, 0], [1, 0]], [[0, 0], [1, 0]]] };
    // Two rooms: the top row and the bottom row.
    const p = puzzle(4, canon, { grids: { h: [[1, 1]], v: [[0], [0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "h:0,1": 1, "v:0,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "v:1,0": 1 })).toBe(false);
    expect(matchesSolution(puzzle(4, canon, { grids: { h: [[1, 1]] } }), {})).toBeNull();
  });

  it("omino tree: placed walls must be walls of the solution", () => {
    // The top left cell on its own, the other three together.
    const canon = { rows: 2, cols: 2, numbers: [[1, 0], [0, 0]], arrows: [{ r: 0, c: 0, dir: "right" }] };
    const p = puzzle(38, canon, { grids: { h: [[1, 0]], v: [[1], [0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "v:0,0": 1, "v:1,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "h:0,1": 1 })).toBe(false);
    expect(matchesSolution(puzzle(38, canon, { grids: { h: [[1, 0]] } }), {})).toBeNull();
  });

  it("choco banana: shaded cells on, banana marks off the stored shading", () => {
    const p = puzzle(16, { cells: [[1, 0], [0, 0]] }, { states: [[1, 0], [0, 0]] });
    expect(matchesSolution(p, { "c:0,0": 1, "c:1,0": 2, "c:0,1": 0 })).toBe(true);
    expect(matchesSolution(p, { "c:0,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "c:1,1": 1 })).toBe(false);
    expect(matchesSolution(puzzle(16, { cells: [[1, 0]] }, { states: [[1, 0], [0, 0]] }), {})).toBeNull();
  });

  it("number link: drawn segments must be on the stored paths", () => {
    // 2x3: 1s at (0,0) and (1,2), the path snakes 00-10-11-01-02-12.
    const cells = [[1, 0, 0], [0, 0, 1]];
    const edges = { h: [[0, 1], [1, 0]], v: [[1, 0, 1]] };
    const p = puzzle(17, { cells }, { edges });
    expect(matchesSolution(p, { "h:1,0": 1, "v:0,2": 1, "h:0,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "h:0,0": 1 })).toBe(false);
    expect(matchesSolution(puzzle(17, { cells }, { trail: edges }), {})).toBeNull();
  });

  it("balance link: drawn segments must be on the stored lines", () => {
    // 2x3: a U from (0,0) to (0,2) under the black cell.
    const cells = [[10, 1, 10], [0, 0, 0]];
    const p = puzzle(32, { cells }, { edges: { h: [[0, 0], [1, 1]], v: [[1, 0, 1]] } });
    expect(matchesSolution(p, { "h:1,0": 1, "v:0,2": 1, "h:0,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "v:0,1": 1 })).toBe(false);
  });

  it("l-ring and perfect l-ring: drawn segments must be on the stored loop", () => {
    // 2x3: the loop round the board; the right arrow's arm is 2, the other 1.
    const cells = [[2, 0, 0], [0, 0, 0]];
    for (const type of [33, 42]) {
      const p = puzzle(type, { cells }, { edges: { h: [[1, 1], [1, 1]], v: [[1, 0, 1]] } });
      expect(matchesSolution(p, { "h:0,1": 1, "v:0,2": 1 })).toBe(true);
      expect(matchesSolution(p, { "v:0,1": 1 })).toBe(false);
    }
  });

  it("country road, yajilix and majority yajilix: segments and marks against the stored loop", () => {
    // 2x3: the loop round the left four cells.
    const cells = [[null, null, null], [null, null, null]];
    for (const type of [41, 46, 47]) {
      const p = puzzle(type, { cells }, { edges: { h: [[1, 0], [1, 0]], v: [[1, 1, 0]] } });
      expect(matchesSolution(p, { "h:0,0": 1, "v:0,1": 1, "m:1,1": 2, "m:0,2": 1 })).toBe(true);
      expect(matchesSolution(p, { "h:0,1": 1 })).toBe(false);
      expect(matchesSolution(p, { "m:0,0": 1 })).toBe(false);
      expect(matchesSolution(p, { "m:1,2": 2 })).toBe(false);
    }
  });

  it("picto link: drawn segments and singles must be in the stored answer", () => {
    // The doc example: 2s down column 0, 4s along row 2, a 1 at (0,4).
    const cells = [[2, 0, 0, 0, 1], [2, 0, 0, 0, 0], [0, 4, 0, 0, 4], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
    const h = cells.map((_, r) => [0, 0, 0, 0].map((_, c) => (r === 2 && c >= 1 ? 1 : 0)));
    const v = [0, 1, 2, 3].map((r) => [0, 0, 0, 0, 0].map((_, c) => (r === 0 && c === 0 ? 1 : 0)));
    const p = puzzle(27, { cells }, { edges: { h, v }, singles: [[0, 4]] });
    expect(matchesSolution(p, { "h:2,2": 1, "v:0,0": 1, "s:0,4": 1, "h:0,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "h:3,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "s:1,1": 1 })).toBe(false);
    expect(matchesSolution(puzzle(27, { cells }, { edges: { h, v } }), {})).toBeNull();
  });

  it("yajilin: shading, marks and lines against the stored answer", () => {
    // 3x4, clue at (0,1); the corner (0,0) is shaded and the loop fills the rest.
    const solution = {
      blacks: [[1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
      edges: { h: [[0, 0, 1], [1, 1, 0], [1, 1, 1]], v: [[0, 0, 1, 1], [1, 0, 0, 1]] },
    };
    const cells = [[null, { dir: "left", num: 1 }, null, null], [null, null, null, null], [null, null, null, null]];
    const p = puzzle(13, { cells }, solution);
    expect(matchesSolution(p, { "b:0,0": 1, "b:1,1": 2, "h:1,0": 1, "v:0,3": 1 })).toBe(true);
    expect(matchesSolution(p, { "b:1,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "b:0,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "h:0,0": 1 })).toBe(false);
    expect(matchesSolution(puzzle(13, { cells: [[null, null], [null, null]] }, solution), {})).toBeNull();
  });

  it("kuralin: shading, marks and lines against the stored answer", () => {
    // 2x3 with a gray circle between (0,0) and (0,1): the loop is the right 2x2.
    const solution = { blacks: [[1, 0, 0], [1, 0, 0]], edges: { h: [[0, 1], [0, 1]], v: [[0, 1, 1]] } };
    const canon = { width: 3, height: 2, circles: [{ dr: 1, dc: 2, color: 2 }] };
    const p = puzzle(28, canon, solution);
    expect(matchesSolution(p, { "b:0,0": 1, "b:1,1": 2, "h:0,1": 1, "v:0,2": 1 })).toBe(true);
    expect(matchesSolution(p, { "b:0,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "b:1,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "h:0,0": 1 })).toBe(false);
    expect(matchesSolution(puzzle(28, { ...canon, width: 2 }, solution), {})).toBeNull();
  });

  it("hell golf: every stop so far must be the stored trail's", () => {
    // 2x3: ball 0 (2) slides right then down, ball 1 (1) steps right.
    const canon = {
      lakes: [[0, 0, 0], [0, 0, 0]],
      balls: [{ r: 0, c: 0, n: 2 }, { r: 1, c: 0, n: 1 }],
      goals: [[1, 2], [1, 1]],
    };
    const solution = { trails: [{ path: [[0, 0], [0, 2], [1, 2]] }, { path: [[1, 0], [1, 1]] }] };
    const p = puzzle(19, canon, solution);
    expect(matchesSolution(p, {})).toBe(true);
    expect(matchesSolution(p, { "t:0:1": 3, "t:0:2": 6, "t:1:1": 5 })).toBe(true);
    expect(matchesSolution(p, { "t:0:1": 3, "t:0:2": 0 })).toBe(true); // retracted
    expect(matchesSolution(p, { "t:0:1": 2 })).toBe(false);
    expect(matchesSolution(p, { "t:1:1": 5, "t:1:2": 6 })).toBe(false); // past the end
    expect(matchesSolution(puzzle(19, canon, { trails: [solution.trails[0]] }), {})).toBeNull();
  });

  it("tentai show: every wall drawn must be one of the stored walls", () => {
    // 2x3: the left column is one galaxy, the 2x2 beside it another.
    const canon = { width: 3, height: 2, dots: [{ dr: 2, dc: 1, color: 0 }, { dr: 2, dc: 4, color: 1 }] };
    const solution = { edges: { h: [[0, 0, 0]], v: [[1, 0], [1, 0]] } };
    const p = puzzle(20, canon, solution);
    expect(matchesSolution(p, { "v:0,0": 1, "h:0,1": 0 })).toBe(true);
    expect(matchesSolution(p, { "v:0,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "h:0,2": 1 })).toBe(false);
    expect(matchesSolution(puzzle(20, { ...canon, width: 4 }, solution), {})).toBeNull();
  });

  it("skeleton puzzle: placed words against the stored placements", () => {
    const canon = { cells: [[1, 1, 1], [0, 0, 1], [0, 0, 1]], words: [{ word: "サクラ" }, { word: "ラッパ" }] };
    const across = { word: 0, r: 0, c: 0, dir: "across" };
    const p = puzzle(35, canon, { placements: [across, { word: 1, r: 0, c: 2, dir: "down" }] });
    expect(matchesSolution(p, {})).toBe(true);
    expect(matchesSolution(p, { "p:0": 1, "p:1": 2 })).toBe(true);
    expect(matchesSolution(p, { "p:0": 0 })).toBe(true); // cleared
    expect(matchesSolution(p, { "p:0": 2 })).toBe(false);
    expect(matchesSolution(puzzle(35, canon, { placements: [across] }), {})).toBeNull();
  });

  it("number skeleton: either copy of a repeated number is right", () => {
    const canon = { cells: [[1, 1, 0, 1, 1], [0, 0, 0, 0, 0], [1, 1, 0, 0, 0]], numbers: ["12", "12", "34"] };
    const at = (number: number, r: number, c: number) => ({ number, r, c, dir: "across" });
    const p = puzzle(69, canon, { placements: [at(0, 0, 0), at(1, 0, 3), at(2, 2, 0)] });
    expect(matchesSolution(p, { "p:0": 2, "p:1": 1 })).toBe(true);
    expect(matchesSolution(p, { "p:0": 1, "p:2": 2 })).toBe(false);
  });

  it("sinkamino: placed squares and marks against the stored grid", () => {
    const canon = { cells: [[2, 0, 0], [1, 0, 2]], arrows: [[[0, 0], [0, 1], [0, 2]]] };
    const p = puzzle(31, canon, { states: [[0, 0, 1], [0, 0, 0]] });
    expect(matchesSolution(p, { "2,0": 1, "1,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "2,0": 2 })).toBe(false);
    expect(matchesSolution(puzzle(31, canon, { states: [[0, 0, 1]] }), {})).toBeNull();
  });

  it("ripple effect: entered numbers must match the stored grid", () => {
    const p = puzzle(25, { cells: [[0, 0, 0]] }, { numbers: [[1, 2, 1]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "2,0": 3 })).toBe(false);
    expect(matchesSolution(puzzle(25, { cells: [[0, 0]] }, { numbers: [[1, 2, 1]] }), {})).toBeNull();
  });

  it("minus room: entered numbers must match the stored grid", () => {
    const p = puzzle(39, { rows: 2, cols: 2, max: 3, cells: [[0, 0], [1, 0]] }, { numbers: [[3, 3], [1, 3]] });
    expect(matchesSolution(p, { "0,0": 3, "1,1": 3 })).toBe(true);
    expect(matchesSolution(p, { "0,0": 3, "1,0": 2 })).toBe(false);
  });

  it("half-full paint: shaded cells and dots against the stored grid", () => {
    const p = puzzle(48, { width: 3, height: 2 }, { states: [[1, 0, 1], [1, 0, 1]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": 2, "2,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "1,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
    expect(matchesSolution(puzzle(48, { width: 2, height: 2 }, { states: [[1, 0, 1]] }), {})).toBeNull();
  });

  it("tetro chain k: shaded cells and dots against the stored grid", () => {
    const p = puzzle(50, { width: 3, height: 2 }, { states: [[1, 1, 0], [1, 1, 0]] });
    expect(matchesSolution(p, { "0,0": 1, "2,0": 2, "1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "2,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
  });

  it("balloon box: strings and walls against the stored answer", () => {
    const p = puzzle(70, { cells: [[1, -1, -1, 1]] }, { lines: { h: [[1, 0, 1]], v: [] }, walls: { h: [], v: [[0, 1, 0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "wv:0,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:0,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "wv:0,0": 1 })).toBe(false);
  });

  it("mannequin gate 2: shaded cells and dots against the stored grid", () => {
    const p = puzzle(43, { rows: 2, cols: 3, lines: [] }, { shaded: [[1, 1, 0], [1, 1, 0]] });
    expect(matchesSolution(p, { "c:0,0": 1, "c:2,0": 2, "c:1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "c:2,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "c:0,1": 2 })).toBe(false);
  });

  it("hashi: bridges against the stored answer", () => {
    const p = puzzle(34, { cells: [[3, 0, 2], [1, 0, 0]] }, { bridges: { h: [[2, 2], [0, 0]], v: [[1, 0, 0]] } });
    expect(matchesSolution(p, { "h:0,0": 2, "h:0,1": 1, "v:0,0": 1 })).toBe(true);
    expect(matchesSolution(p, { "v:0,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "v:0,2": 1 })).toBe(false);
  });

  it("whimsical knight: segments against the stored answer", () => {
    const p = puzzle(37, { rows: 3, cols: 3, gray: [[0, 0], [0, 0]], circles: [], squares: [] }, { segments: [[[0, 0], [0, 1]], [[0, 0], [1, 0]], [[0, 1], [1, 0]]] });
    expect(matchesSolution(p, { "s:0,0,0,1": 1, "s:0,0,1,0": 1 })).toBe(true);
    expect(matchesSolution(p, { "s:0,0,1,2": 1 })).toBe(false);
  });

  it("melon pie: segments and crosses against the stored answer", () => {
    const p = puzzle(49, { width: 2, height: 1, circles: [] }, { edges: { h: [[1, 1], [0, 0]], v: [[0, 0, 1]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "h:1,1": 2, "v:0,2": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "v:0,2": 2 })).toBe(false);
  });

  it("chain block: shaded cells and dots against the stored grid", () => {
    const p = puzzle(51, { cells: [[4, 0, 0], [0, 0, 0]] }, { states: [[1, 1, 0], [1, 1, 0]] });
    expect(matchesSolution(p, { "0,0": 1, "2,0": 2, "1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "2,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
  });

  it("kurodoko: shaded cells and dots against the stored grid", () => {
    const p = puzzle(73, { cells: [[2, 0, 0], [0, 0, 4]] }, { states: [[0, 1, 0], [0, 0, 0]] });
    expect(matchesSolution(p, { "1,0": 1, "2,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "0,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "1,0": 2 })).toBe(false);
  });

  it("yajisan-kazusan: shaded cells and dots against the stored grid, clue cells too", () => {
    const p = puzzle(75, { cells: [[{ dir: "right", num: 2 }, null, null]] }, { states: [[1, 0, 0]] });
    expect(matchesSolution(p, { "0,0": 1, "2,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "0,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
  });

  it("middle loop: segments and marks against the stored loop", () => {
    // 3 wide, 2 high: the loop round the left four cells.
    const p = puzzle(76, { width: 3, height: 2, dots: [{ dr: 1, dc: 2 }] }, { edges: { h: [[1, 0], [1, 0]], v: [[1, 1, 0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "v:0,1": 1, "m:1,1": 2, "m:0,2": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:0,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "m:0,0": 1 })).toBe(false);
  });

  it("dotchi loop: segments and marks against the stored loop", () => {
    const canon = { cells: [[1, 0, 2], [0, 0, 0]], grids: { h: [[0, 0, 0]], v: [[0, 1], [0, 1]] } };
    const p = puzzle(77, canon, { edges: { h: [[1, 0], [1, 0]], v: [[1, 1, 0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "v:0,1": 1, "m:1,1": 2, "m:1,2": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:0,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "m:0,1": 1 })).toBe(false);
  });

  it("icebarn: segments and marks against the stored line", () => {
    const canon = { cells: [[0, 1, 0], [0, 0, 0]], arrows: { h: [[0, 0], [0, 0]], v: [[0, 0, 0]] }, in: { side: "left", index: 0 }, out: { side: "right", index: 1 } };
    const p = puzzle(79, canon, { edges: { h: [[1, 1], [0, 0]], v: [[0, 0, 1]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "v:0,2": 1, "m:0,1": 2, "m:1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "m:0,1": 1 })).toBe(false);
  });

  it("kinkonkan: mirrors and no-mirror marks against the stored grid", () => {
    const canon = { grids: { h: [[1, 1]], v: [[0], [0]] }, clues: { top: ["", ""], right: ["", ""], bottom: ["", ""], left: ["", ""] } };
    const p = puzzle(78, canon, { mirrors: [[1, 0], [0, 2]] });
    expect(matchesSolution(p, { "c:0,0": 1, "c:0,1": 3, "c:1,1": 2, "c:1,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "c:0,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "c:0,0": 3 })).toBe(false);
    expect(matchesSolution(p, { "c:0,1": 1 })).toBe(false);
  });

  it("sukoro: numbers, circles and crosses against the stored grid", () => {
    const p = puzzle(74, { cells: [[1, 0, 0], [0, 0, 0]] }, { numbers: [[1, 2, 1], [0, 0, 0]] });
    expect(matchesSolution(p, { "1,0": 2, "2,0": 5, "0,1": 6 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 3 })).toBe(false);
    expect(matchesSolution(p, { "1,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "1,1": 5 })).toBe(false);
    expect(matchesSolution(p, { "2,0": 6 })).toBe(false);
  });

  it("nikuzuke: borders against the stored answer", () => {
    const p = puzzle(54, { cells: [[2, 0], [0, 2]], skeletons: [] }, { grids: { h: [[1, 1]], v: [[0], [0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "h:0,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "v:0,0": 1 })).toBe(false);
  });

  it("heyamaru: circles and dots against the stored answer", () => {
    const p = puzzle(55, { width: 3, height: 1, rooms: [{ r: 0, c: 0, w: 3, h: 1, clue: 3 }] }, { states: [[2, 0, 1]] });
    expect(matchesSolution(p, { "0,0": 2, "1,0": 3, "2,0": 1 })).toBe(true);
    expect(matchesSolution(p, { "0,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "2,0": 3 })).toBe(false);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
  });

  it("three-way road: shaded cells and dots against the stored grid", () => {
    const p = puzzle(56, { width: 3, height: 2, triangles: [], circles: [] }, { states: [[1, 1, 0], [1, 1, 0]] });
    expect(matchesSolution(p, { "0,0": 1, "2,0": 2, "1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "2,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
  });

  it("dumbbell: dumbbells and marks against the stored answer", () => {
    const p = puzzle(57, { cells: [[0, 0, 0], [0, 0, 0]], grids: { h: [[0, 0, 0]], v: [[0, 0], [0, 0]] } }, { dumbbells: [[0, 0, 0, 2]] });
    expect(matchesSolution(p, { "d:0,0,0,2": 1, "x:1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "d:1,0,1,2": 1 })).toBe(false);
    expect(matchesSolution(p, { "x:0,1": 1 })).toBe(false);
  });

  it("ore dango: shaded cells and dots against the stored grid", () => {
    const p = puzzle(58, { circles: [[1, 1, 1], [1, 1, 1]], clues: [[-1, -1, -1], [-1, -1, -1]], links: [] }, { states: [[1, 1, 0], [1, 1, 0]] });
    expect(matchesSolution(p, { "0,0": 1, "2,0": 2, "1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "2,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
  });

  it("dot plate: lines and crosses against the stored answer", () => {
    const p = puzzle(59, { dots: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], grids: { h: [[0, 0]], v: [[0], [0]] } }, { grids: { h: [[1, 0]], v: [[1], [0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "h:0,1": 2, "v:0,0": 1 })).toBe(true);
    expect(matchesSolution(p, { "v:1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "h:0,0": 2 })).toBe(false);
  });

  it("staring arrows 2: arrows and dots against the stored answer", () => {
    const p = puzzle(60, { cells: [[-1, -1, -1], [-1, -1, -1]] }, { arrows: [[2, 0, 4], [0, 0, 0]] });
    expect(matchesSolution(p, { "0,0": 2, "0,1": 5, "0,2": 4 })).toBe(true);
    expect(matchesSolution(p, { "0,2": 2 })).toBe(false);
    expect(matchesSolution(p, { "0,0": 5 })).toBe(false);
    expect(matchesSolution(p, { "1,1": 1 })).toBe(false);
  });

  it("fake arrow: segments and marks against the stored answer", () => {
    const p = puzzle(61, { cells: [[0, 2, 0, 0], [0, 3, 0, 1]], grids: { h: [[0, 0, 0, 0]], v: [[0, 0, 0], [0, 0, 0]] } }, { edges: { h: [[1, 1, 0], [1, 1, 0]], v: [[1, 0, 1, 0]] }, fakes: [[0, 0, 0, 0], [0, 1, 0, 0]] });
    expect(matchesSolution(p, { "h:0,0": 1, "m:0,1": 2, "m:1,1": 1, "m:0,0": 2, "m:0,3": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:0,2": 1 })).toBe(false);
    expect(matchesSolution(p, { "m:0,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "m:1,1": 2 })).toBe(false);
    expect(matchesSolution(p, { "m:0,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "m:0,3": 2 })).toBe(false);
  });

  it("double l-ring: segments against the stored answer", () => {
    const p = puzzle(68, { cells: [[0, 0, 0], [0, 0, 0]] }, { edges: { h: [[1, 0], [1, 0]], v: [[1, 1, 0]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "v:0,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "h:0,1": 1 })).toBe(false);
  });

  it("nuritwin: shaded cells and marks against the stored grid", () => {
    const p = puzzle(9, { cells: [[0, 0, 0], [0, 0, 0]] }, { states: [[1, 0, 1], [1, 0, 1]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": 2, "2,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "1,1": 1 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
    expect(matchesSolution(puzzle(9, { cells: [[0, 0]] }, { states: [[1, 0, 1]] }), {})).toBeNull();
  });

  it("norinori: shaded cells and marks against the stored grid", () => {
    const p = puzzle(23, { grids: { h: [], v: [[0, 1, 0, 0]] } }, { states: [[1, 1, 0, 1, 1]] });
    expect(matchesSolution(p, { "c:0,0": 1, "c:2,0": 2, "c:4,0": 1 })).toBe(true);
    expect(matchesSolution(p, { "c:2,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "c:3,0": 2 })).toBe(false);
    expect(matchesSolution(puzzle(23, { grids: { h: [], v: [[0]] } }, { states: [[1, 1, 0, 1, 1]] }), {})).toBeNull();
  });

  it("hitori: shaded cells and marks against the stored grid", () => {
    const p = puzzle(26, { cells: [[1, 1, 1]] }, { states: [[1, 0, 1]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "2,0": 2 })).toBe(false);
    expect(matchesSolution(puzzle(26, { cells: [[1, 1]] }, { states: [[1, 0, 1]] }), {})).toBeNull();
  });

  it("heyawake: shaded cells and marks against the stored grid", () => {
    const p = puzzle(21, { width: 4, height: 1, rooms: [] }, { states: [[1, 0, 0, 1]] });
    expect(matchesSolution(p, { "0,0": 1, "1,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "3,0": 2 })).toBe(false);
    expect(matchesSolution(puzzle(21, { width: 3, height: 1, rooms: [] }, { states: [[1, 0, 0, 1]] }), {})).toBeNull();
  });

  it("nurikabe: sea cells and island marks against the stored grid", () => {
    const p = puzzle(24, { cells: [[1, 0], [0, 0]] }, { states: [[0, 1], [1, 1]] });
    expect(matchesSolution(p, { "1,0": 1, "1,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "0,1": 2 })).toBe(false);
    expect(matchesSolution(puzzle(24, { cells: [[1, 0]] }, { states: [[0, 1], [1, 1]] }), {})).toBeNull();
  });

  it("corner chain: shaded cells and marks against the stored grid", () => {
    const p = puzzle(30, { cells: [[2, 0, 0]] }, { states: [[0, 0, 1]] });
    expect(matchesSolution(p, { "2,0": 1, "1,0": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "2,0": 2 })).toBe(false);
  });

  it("akari: bulbs and marks against the stored grid", () => {
    const p = puzzle(18, { cells: [[5, -1, 5], [-1, 4, -1], [5, -1, 5]] }, { states: [[0, 1, 0], [1, 0, 1], [0, 1, 0]] });
    expect(matchesSolution(p, { "1,0": 1, "0,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 2 })).toBe(false);
  });

  it("fillomino: numbers must match, walls must sit between different numbers", () => {
    const p = puzzle(14, { cells: [[1, 2, 0]] }, { numbers: [[1, 2, 2]], edges: { h: [], v: [[1, 0]] } });
    expect(matchesSolution(p, { "c:2,0": 2, "v:0,0": 1 })).toBe(true);
    expect(matchesSolution(p, { "c:2,0": 3 })).toBe(false);
    expect(matchesSolution(p, { "v:0,1": 1 })).toBe(false); // a wall inside the 2-room
  });

  it("pencils: trails, placed heads and walls against the stored answer", () => {
    // 1x3, nothing given: body (0,0), head (0,1) pointing right, trail to (0,2).
    const sol = { trails: { h: [[0, 1]], v: [] }, heads: [[0, -4, 0]], edges: { h: [], v: [[1, 0]] } };
    const p = puzzle(8, { cells: [[0, 0, 0]] }, sol);
    expect(matchesSolution(p, { "th:0,1": 1, "hd:0,1": -4, "ev:0,0": 1 })).toBe(true);
    expect(matchesSolution(p, { "th:0,0": 1 })).toBe(false);
    expect(matchesSolution(p, { "hd:0,1": -3 })).toBe(false);
    expect(matchesSolution(p, { "ev:0,1": 1 })).toBe(false);
    expect(matchesSolution(puzzle(8, { cells: [[0, 0]] }, sol), {})).toBeNull();
  });

  it("shikaku: drawn rectangles must be the solution's", () => {
    const p = puzzle(22, { cells: [[1, 2, 0]] }, { rects: [{ r: 0, c: 0, w: 1, h: 1 }, { r: 0, c: 1, w: 2, h: 1 }] });
    expect(matchesSolution(p, { "rect:0,1": 2001 })).toBe(true);
    expect(matchesSolution(p, { "rect:0,0": 2001 })).toBe(false); // 2x1 at the corner
    expect(matchesSolution(p, { "rect:0,2": 1001 })).toBe(false);
  });

  it("nurimaze: painted rooms black, marked rooms white", () => {
    const p = puzzle(3, { cells: [[3, 0], [0, 4]] }, { states: [[2, 1], [2, 2]] });
    expect(matchesSolution(p, { "1,0": 1, "0,1": 2 })).toBe(true);
    expect(matchesSolution(p, { "1,0": 2 })).toBe(false);
    expect(matchesSolution(p, { "0,1": 1 })).toBe(false);
  });

  it("slitherlink: lines and crosses on both edge grids", () => {
    // One cell: its loop is all four edges.
    const p = puzzle(5, { cells: [[4]] }, { edges: { h: [[1], [1]], v: [[1, 1]] } });
    expect(matchesSolution(p, { "h:0,0": 1, "v:0,1": 1 })).toBe(true);
    expect(matchesSolution(p, { "v:0,0": 2 })).toBe(false);
  });

  it("picturesque maze: the path's segments are the shortest route's", () => {
    // 2x2, in at the top left, out at the bottom right, by way of the top right.
    const sol = { edges: { h: [[1], [0]], v: [[0, 1]] } };
    const p = puzzle(44, { width: 2, height: 2 }, sol);
    expect(matchesSolution(p, {})).toBe(true);
    expect(matchesSolution(p, { "h:0,0": 1, "v:0,1": 1, "v:0,0": 0 })).toBe(true);
    expect(matchesSolution(p, { "v:0,0": 1 })).toBe(false);
    expect(matchesSolution(puzzle(44, { width: 3, height: 2 }, sol), {})).toBeNull();
  });

  it("every type with a solver has a check", () => {
    const checked = new Set(checkedPuzzleTypes());
    expect(registeredPuzzleTypes().filter((t) => !checked.has(t))).toEqual([]);
  });
});
