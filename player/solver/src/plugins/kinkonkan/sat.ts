import { SearchBudget, Verdict } from "../../drivers";
import { classifySat } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { roomsOf, toRows } from "../shading/rooms";

/** Canonical Kinkonkan (schemas/canon/kinkonkan.json). */
export interface KinkonkanCanon {
  /** Room walls: h below a cell, v to its right. */
  grids: { h: number[][]; v: number[][] };
  /** "" or a letter and a number, such as "A2". */
  clues: { top: string[]; right: string[]; bottom: string[]; left: string[] };
}

export interface KinkonkanSolution {
  /** 0 = none, 1 = "/", 2 = "\". */
  mirrors: number[][];
}

/** The sides of a cell. */
const [UP, RIGHT, DOWN, LEFT] = [0, 1, 2, 3];
/** Light coming in at a side leaves at this one, by what the cell holds. */
const LEAVES = [
  [DOWN, LEFT, UP, RIGHT],
  [LEFT, DOWN, RIGHT, UP],
  [RIGHT, UP, LEFT, DOWN],
];

/**
 * A variable per cell for each mirror, one mirror per room, and per cell side and letter "this
 * letter's light crosses here". What a cell holds says which of its sides have the same light;
 * on the border the clues give it. So each light comes out at its twin.
 *
 * The number counts the mirror sides that the letter's light meets. A ring of light inside the
 * grid, which comes from no clue, could take a letter and add to its count. Such a ring is found
 * on the model, and told to have no light.
 */
export function classifyKinkonkan(
  { grids, clues }: KinkonkanCanon,
  budget?: SearchBudget,
  options?: SatOptions,
): { verdict: Verdict; solution: KinkonkanSolution | null } {
  const [rows, cols] = [clues.left.length, clues.top.length];
  const cells = Array.from({ length: rows * cols }, (_, x) => x);
  // Cell sides, shared by the two cells at them: first the horizontal ones, then the vertical.
  const across = (r: number, c: number) => r * cols + c;
  const upright = (r: number, c: number) => (rows + 1) * cols + r * (cols + 1) + c;
  const sides = cells.map((x) => {
    const [r, c] = [Math.floor(x / cols), x % cols];
    return [across(r, c), upright(r, c + 1), across(r + 1, c), upright(r, c)];
  });
  const sideCount = (rows + 1) * cols + rows * (cols + 1);

  const border = new Map<number, string>();
  clues.top.forEach((clue, c) => border.set(across(0, c), clue));
  clues.bottom.forEach((clue, c) => border.set(across(rows, c), clue));
  clues.left.forEach((clue, r) => border.set(upright(r, 0), clue));
  clues.right.forEach((clue, r) => border.set(upright(r, cols), clue));
  const given = [...new Set([...border.values()].filter((clue) => clue !== ""))];

  return classifySat((cnf) => {
    const slash = cells.map(cnf.fresh);
    const backslash = cells.map(cnf.fresh);
    for (const room of roomsOf(rows, cols, grids).rooms) cnf.exactlyOne(room.flatMap((x) => [slash[x], backslash[x]]));

    /** light[k][s]: the light of clue k crosses side s. */
    const light = given.map((clue) => {
      cnf.checkTime();
      const on = Array.from({ length: sideCount }, cnf.fresh);
      for (const [s, here] of border) cnf.clause(here === clue ? on[s] : on[s] ^ 1);
      const hits: number[] = [];
      for (const x of cells) {
        const unless = [[slash[x], backslash[x]], [slash[x] ^ 1], [backslash[x] ^ 1]];
        LEAVES.forEach((leaves, holds) => {
          for (const from of [UP, RIGHT, DOWN, LEFT]) {
            cnf.clause(...unless[holds], on[sides[x][from]] ^ 1, on[sides[x][leaves[from]]]);
          }
        });
        // Either mirror has one face up and one down.
        for (const face of [UP, DOWN]) {
          const hit = cnf.fresh();
          const q = on[sides[x][face]];
          cnf.clause(hit ^ 1, q);
          cnf.clause(hit ^ 1, slash[x], backslash[x]);
          cnf.clause(hit, q ^ 1, slash[x] ^ 1);
          cnf.clause(hit, q ^ 1, backslash[x] ^ 1);
          hits.push(hit);
        }
      }
      cnf.exactly(Number(clue.slice(1)), hits);
      return on;
    });
    for (let s = 0; s < sideCount; s++) if (!border.has(s)) cnf.atMost(1, light.map((on) => on[s]));

    return () => {
      const holds = cells.map((x) => (cnf.on(slash[x]) ? 1 : cnf.on(backslash[x]) ? 2 : 0));
      /** The sides and cells that light meets going into cell x at a side, until it leaves or is back. */
      const follow = (x: number, from: number) => {
        const met = { sides: new Set([sides[x][from]]), cells: new Set<number>() };
        for (;;) {
          met.cells.add(x);
          const to = LEAVES[holds[x]][from];
          const s = sides[x][to];
          if (met.sides.has(s)) return met;
          met.sides.add(s);
          if (border.has(s)) return met;
          x += [-cols, 1, cols, -1][to];
          from = (to + 2) % 4;
        }
      };

      const fromBorder = new Set<number>();
      for (const x of cells) {
        for (const d of [UP, RIGHT, DOWN, LEFT]) {
          if (border.has(sides[x][d]) && !fromBorder.has(sides[x][d])) for (const s of follow(x, d).sides) fromBorder.add(s);
        }
      }
      let rings = false;
      for (const x of cells) {
        const s = sides[x][DOWN];
        if (fromBorder.has(s) || !light.some((on) => cnf.on(on[s]))) continue;
        const ring = follow(x, DOWN);
        for (const t of ring.sides) fromBorder.add(t); // done with this one
        const differs = [...ring.cells].flatMap((y) => [[slash[y], backslash[y]], [slash[y] ^ 1], [backslash[y] ^ 1]][holds[y]]);
        for (const on of light) cnf.clause(...differs, on[s] ^ 1);
        rings = true;
      }
      if (rings) return null;
      return {
        solution: { mirrors: toRows(holds, cols) },
        key: cells.flatMap((x) => (holds[x] === 0 ? [] : [(holds[x] === 1 ? slash : backslash)[x]])),
      };
    };
  }, budget, options);
}
