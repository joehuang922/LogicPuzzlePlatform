import { IcebarnCanon, IcebarnOpening } from "../types/canon";
import { Loop } from "./countryRoadRules";

// The line, the marks and their player values ("h:r,c", "v:r,c", "m:r,c") are Country Road's.
export { CROSS, DOT, fromValues, toValues } from "./countryRoadRules";
export type { Loop } from "./countryRoadRules";

export const ICE = 1;
/** An arrow's way: along its row or column (right, down), or back (left, up). */
export const ALONG = 1;
export const BACK = 2;
export const SIDES: IcebarnOpening["side"][] = ["top", "right", "bottom", "left"];

type Cell = [number, number];
type Key = string; // "h:r,c" / "v:r,c", or "in" / "out" for the stubs through the border

/** Up, right, down, left; the opposite of d is d ^ 2. */
const STEPS: Cell[] = [[-1, 0], [0, 1], [1, 0], [0, -1]];

export function dims(canon: IcebarnCanon): { rows: number; cols: number } {
  return { rows: canon.cells.length, cols: canon.cells[0]?.length ?? 0 };
}

/** The cell an opening leads to. */
export function openingCell(rows: number, cols: number, { side, index }: IcebarnOpening): Cell {
  if (side === "top") return [0, index];
  if (side === "bottom") return [rows - 1, index];
  return side === "left" ? [index, 0] : [index, cols - 1];
}

/** The segment leaving a cell in direction d. */
function segmentAt([r, c]: Cell, d: number): Key {
  if (d === 0) return `v:${r - 1},${c}`;
  if (d === 1) return `h:${r},${c}`;
  return d === 2 ? `v:${r},${c}` : `h:${r},${c - 1}`;
}

/** What touches a cell up, right, down and left: a drawn segment, a stub, or null. */
function sidesOf(canon: IcebarnCanon, line: Loop): (Key | null)[][][] {
  const { rows, cols } = dims(canon);
  const sides = canon.cells.map((row, r) =>
    row.map((_, c): (Key | null)[] => [
      line.v[r - 1]?.[c] === 1 ? `v:${r - 1},${c}` : null,
      line.h[r]?.[c] === 1 ? `h:${r},${c}` : null,
      line.v[r]?.[c] === 1 ? `v:${r},${c}` : null,
      line.h[r]?.[c - 1] === 1 ? `h:${r},${c - 1}` : null,
    ])
  );
  for (const key of ["in", "out"] as const) {
    const [r, c] = openingCell(rows, cols, canon[key]);
    if (sides[r]?.[c]) sides[r][c][SIDES.indexOf(canon[key].side)] = key;
  }
  return sides;
}

/** One segment as the line passes it: out of a cell in direction `d`. */
export interface Step {
  key: Key;
  d: number;
}

/** A stretch of line that can only be passed in one go, either way round. */
interface Strand {
  steps: Step[];
  closed: boolean;
  /** 1 = the arrows, IN and OUT on it point along `steps`, -1 = against, 0 = there are none. */
  way: number;
  /** They don't agree. */
  torn: boolean;
}

/** 1 / -1: a step goes with / against the arrow, IN or OUT on it; 0: nothing there. */
function agrees(canon: IcebarnCanon, { key, d }: Step): number {
  const inward = (key === "in" || key === "out") && SIDES[d ^ 2] === canon[key].side;
  if (key === "in") return inward ? 1 : -1;
  if (key === "out") return inward ? -1 : 1;
  const [r, c] = key.slice(2).split(",").map(Number);
  const arrow = canon.arrows[key[0] as "h" | "v"][r][c];
  if (arrow === 0) return 0;
  return (arrow === ALONG) === (d === 1 || d === 2) ? 1 : -1;
}

/**
 * The drawing cut into strands. The line goes straight on through ice, and through a white cell
 * with two segments; it stops at a loose end, a branch, or a turn on ice.
 */
function strandsOf(canon: IcebarnCanon, sides: (Key | null)[][][]): Strand[] {
  const { rows, cols } = dims(canon);
  /** Having come into a cell in direction d, the direction the line leaves it in. */
  const onward = ([r, c]: Cell, d: number): number | null => {
    const here = sides[r][c];
    if (canon.cells[r][c] === ICE) return here[d] ? d : null;
    const others = [0, 1, 2, 3].filter((e) => e !== (d ^ 2) && here[e]);
    return others.length === 1 ? others[0] : null;
  };
  const seen = new Set<Key>();
  /** The steps after leaving `cell` in direction d, until the line stops or is back at `first`. */
  const follow = (cell: Cell, d: number, first: Key): { steps: Step[]; closed: boolean } => {
    const steps: Step[] = [];
    for (;;) {
      const next: Cell = [cell[0] + STEPS[d][0], cell[1] + STEPS[d][1]];
      if (next[0] < 0 || next[1] < 0 || next[0] >= rows || next[1] >= cols) return { steps, closed: false };
      const turn = onward(next, d);
      if (turn === null) return { steps, closed: false };
      const key = sides[next[0]][next[1]][turn]!;
      if (key === first) return { steps, closed: true };
      seen.add(key);
      steps.push({ key, d: turn });
      [cell, d] = [next, turn];
    }
  };
  const strands: Strand[] = [];
  sides.forEach((row, r) =>
    row.forEach((here, c) =>
      here.forEach((key, d) => {
        if (!key || seen.has(key)) return;
        seen.add(key);
        const ahead = follow([r, c], d, key);
        const far: Cell = [r + STEPS[d][0], c + STEPS[d][1]];
        const behind = ahead.closed ? [] : follow(far, d ^ 2, key).steps;
        const steps = [...behind.reverse().map((s) => ({ key: s.key, d: s.d ^ 2 })), { key, d }, ...ahead.steps];
        const ways = new Set(steps.map((s) => agrees(canon, s)).filter((w) => w !== 0));
        strands.push({ steps, closed: ahead.closed, way: ways.size === 1 ? [...ways][0] : 0, torn: ways.size > 1 });
      })
    )
  );
  return strands;
}

/** Every arrow's segment. */
function arrowKeys(canon: IcebarnCanon): Key[] {
  return (["h", "v"] as const).flatMap((kind) =>
    canon.arrows[kind].flatMap((row, r) => row.flatMap((x, c) => (x === 0 ? [] : [`${kind}:${r},${c}`])))
  );
}

/** The ice areas: orthogonally joined ice cells. */
export function iceAreas(cells: number[][]): Cell[][] {
  const seen = new Set<string>();
  const areas: Cell[][] = [];
  cells.forEach((row, r) =>
    row.forEach((x, c) => {
      if (x !== ICE || seen.has(`${r},${c}`)) return;
      seen.add(`${r},${c}`);
      const area: Cell[] = [[r, c]];
      for (const [y, z] of area) {
        for (const [dr, dc] of STEPS) {
          const key = `${y + dr},${z + dc}`;
          if (cells[y + dr]?.[z + dc] !== ICE || seen.has(key)) continue;
          seen.add(key);
          area.push([y + dr, z + dc]);
        }
      }
      areas.push(area);
    })
  );
  return areas;
}

const isDrawn = (line: Loop, key: Key) => {
  const [r, c] = key.slice(2).split(",").map(Number);
  return line[key[0] as "h" | "v"][r]?.[c] === 1;
};

const joinsInToOut = ({ steps }: Strand) => {
  const ends = [steps[0].key, steps[steps.length - 1].key];
  return ends.includes("in") && ends.includes("out");
};

/** One line from IN to OUT, through every ice area and along every arrow, and nothing else. */
export function validateIcebarn(canon: IcebarnCanon, line: Loop): boolean {
  const sides = sidesOf(canon, line);
  const strands = strandsOf(canon, sides);
  return (
    strands.length === 1 &&
    joinsInToOut(strands[0]) &&
    !strands[0].torn &&
    arrowKeys(canon).every((key) => isDrawn(line, key)) &&
    iceAreas(canon.cells).every((area) => area.some(([r, c]) => sides[r][c].some((key) => key)))
  );
}

/** Arrows with a segment through them and ice areas with a segment in them, over all, 0-100. */
export function icebarnProgress(canon: IcebarnCanon, line: Loop): number {
  const arrows = arrowKeys(canon);
  const areas = iceAreas(canon.cells);
  if (arrows.length + areas.length === 0) return 0;
  const drawnAt = (cell: Cell) => [0, 1, 2, 3].some((d) => isDrawn(line, segmentAt(cell, d)));
  const done = arrows.filter((key) => isDrawn(line, key)).length + areas.filter((area) => area.some(drawnAt)).length;
  return (done / (arrows.length + areas.length)) * 100;
}

/** The drawn segments whose direction IN, OUT or an arrow on their stretch of line settles. */
export function knownDirections(canon: IcebarnCanon, line: Loop): Step[] {
  return strandsOf(canon, sidesOf(canon, line))
    .filter(({ way }) => way !== 0)
    .flatMap(({ steps, way }) => steps.map(({ key, d }) => ({ key, d: way === 1 ? d : d ^ 2 })))
    .filter(({ key }) => key !== "in" && key !== "out");
}

export interface Broken {
  segments: Set<string>; // "h:r,c" / "v:r,c"
  arrows: Set<string>; // the same keys, and "in" / "out" for the tags
  ice: Set<string>; // "r,c"
}

/**
 * What the drawing already breaks: branches, turns on ice, closed loops, arrows (and tags) that
 * disagree on one stretch of line, and, once IN and OUT are joined, whatever that line misses.
 */
export function brokenClues(canon: IcebarnCanon, line: Loop): Broken {
  const sides = sidesOf(canon, line);
  const strands = strandsOf(canon, sides);
  const broken: Broken = { segments: new Set(), arrows: new Set(), ice: new Set() };
  const bad = (keys: Key[]) => keys.forEach((key) => key !== "in" && key !== "out" && broken.segments.add(key));
  sides.forEach((row, r) =>
    row.forEach((here, c) => {
      const on = here.filter((key): key is Key => key !== null);
      const turns = on.length === 2 && !(here[0] && here[2]) && !(here[1] && here[3]);
      if (canon.cells[r][c] === ICE ? turns : on.length > 2) bad(on);
    })
  );
  for (const strand of strands) {
    if (strand.closed) bad(strand.steps.map(({ key }) => key));
    if (strand.torn) strand.steps.filter((s) => agrees(canon, s) !== 0).forEach(({ key }) => broken.arrows.add(key));
  }
  const whole = strands.find(joinsInToOut);
  if (whole) {
    const on = new Set(whole.steps.map(({ key }) => key));
    strands.filter((strand) => strand !== whole).forEach(({ steps }) => bad(steps.map(({ key }) => key)));
    arrowKeys(canon).filter((key) => !on.has(key)).forEach((key) => broken.arrows.add(key));
    for (const area of iceAreas(canon.cells)) {
      if (area.some(([r, c]) => sides[r][c].some((key) => key && on.has(key)))) continue;
      area.forEach((cell) => broken.ice.add(cell.join(",")));
    }
  }
  return broken;
}

export interface IcebarnProblem {
  message: string;
  r: number;
  c: number;
}

/** What the API rejects too (semanticChecks[79]). A board with any can't be saved. */
export function icebarnFormatProblems(canon: IcebarnCanon): IcebarnProblem[] {
  const { rows, cols } = dims(canon);
  const problem = (message: string) => ({ message, r: 0, c: 0 });
  if (rows === 0 || cols === 0 || canon.cells.some((row) => row.length !== cols)) {
    return [problem("Rows of cells differ in length")];
  }
  const fits = (g: number[][], h: number, w: number) => g.length === h && g.every((row) => row.length === w);
  if (!fits(canon.arrows.h, rows, cols - 1) || !fits(canon.arrows.v, rows - 1, cols)) {
    return [problem(`Arrows don't match the ${cols}x${rows} grid`)];
  }
  const problems: IcebarnProblem[] = [];
  for (const key of ["in", "out"] as const) {
    const { side, index } = canon[key];
    if (index >= (side === "top" || side === "bottom" ? cols : rows)) problems.push(problem(`${key.toUpperCase()} is off the board`));
  }
  if (canon.in.side === canon.out.side && canon.in.index === canon.out.index) {
    const [r, c] = openingCell(rows, cols, canon.in);
    problems.push({ message: "IN and OUT are at the same place", r, c });
  }
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function icebarnWarnings(canon: IcebarnCanon): IcebarnProblem[] {
  if (icebarnFormatProblems(canon).length > 0) return [];
  const warnings: IcebarnProblem[] = [];
  if (!canon.cells.some((row) => row.includes(ICE))) warnings.push({ message: "No ice", r: 0, c: 0 });
  if (arrowKeys(canon).length === 0) warnings.push({ message: "No arrows", r: 0, c: 0 });
  // Every arrow as if drawn: a white cell is entered once and left once.
  const on = (x: number) => (x === 0 ? 0 : 1);
  const sides = sidesOf(canon, { h: canon.arrows.h.map((row) => row.map(on)), v: canon.arrows.v.map((row) => row.map(on)) });
  sides.forEach((row, r) =>
    row.forEach((here, c) => {
      if (canon.cells[r][c] === ICE) return;
      const ways = here.flatMap((key, d) => (key ? [agrees(canon, { key, d })] : []));
      const place = `R${r + 1}C${c + 1}`;
      if (ways.filter((w) => w === -1).length > 1) warnings.push({ message: `Two arrows point into ${place}`, r, c });
      if (ways.filter((w) => w === 1).length > 1) warnings.push({ message: `Two arrows point out of ${place}`, r, c });
    })
  );
  return warnings;
}
