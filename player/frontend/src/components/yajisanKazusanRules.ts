import { YajisanKazusanCanon, YajisanKazusanClue } from "../types/canon";

// Yajisan-Kazusan (type 75). Cell states: 0 unset, 1 shaded, 2 dot (marked unshaded). Clue
// cells take them too: a clue in a shaded cell is void. Player values: "col,row" -> 1 / 2.

export const UNSET = 0;
export const SHADED = 1;
export const DOT = 2;

export type Cell = [number, number];
export type Dir = YajisanKazusanClue["dir"];

export interface YajisanKazusanProblem {
  message: string;
  r: number;
  c: number;
}

export const DIRS: Dir[] = ["up", "right", "down", "left"];
export const ARROWS: Record<Dir, string> = { up: "↑", right: "→", down: "↓", left: "←" };
const STEP: Record<Dir, Cell> = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] };
const ORTHO: Cell[] = Object.values(STEP);

export function rowsOf(canon: YajisanKazusanCanon): number {
  return canon.cells.length;
}

export function colsOf(canon: YajisanKazusanCanon): number {
  return canon.cells[0]?.length ?? 0;
}

export function fromValues(canon: YajisanKazusanCanon, values: Record<string, number>): number[][] {
  return canon.cells.map((row, r) =>
    row.map((_, c) => {
      const v = values[`${c},${r}`];
      return v === SHADED || v === DOT ? v : UNSET;
    })
  );
}

export function toValues(states: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  states.forEach((row, r) =>
    row.forEach((s, c) => {
      if (s === SHADED || s === DOT) values[`${c},${r}`] = s;
    })
  );
  return values;
}

/** What the cells hold from (r, c), itself left out, to the edge in the arrow's direction. */
export function lineOf<T>(grid: T[][], r: number, c: number, dir: Dir): T[] {
  const [dr, dc] = STEP[dir];
  const out: T[] = [];
  for (let y = r + dr, x = c + dc; grid[y]?.[x] !== undefined; y += dr, x += dc) out.push(grid[y][x]);
  return out;
}

const count = (line: number[], state: number) => line.filter((s) => s === state).length;

/** The shaded cells that touch another shaded cell orthogonally. */
export function touchingShaded(states: number[][]): Cell[] {
  const out: Cell[] = [];
  states.forEach((row, r) =>
    row.forEach((s, c) => {
      if (s === SHADED && ORTHO.some(([dr, dc]) => states[r + dr]?.[c + dc] === SHADED)) out.push([r, c]);
    })
  );
  return out;
}

/** The orthogonally connected areas of unshaded cells, in reading order of their first cell. */
export function unshadedAreas(states: number[][]): Cell[][] {
  const seen = states.map((row) => row.map(() => false));
  const out: Cell[][] = [];
  for (let r = 0; r < states.length; r++) {
    for (let c = 0; c < states[r].length; c++) {
      if (states[r][c] === SHADED || seen[r][c]) continue;
      seen[r][c] = true;
      const area: Cell[] = [[r, c]];
      for (const [y, x] of area) {
        for (const [dr, dc] of ORTHO) {
          const s = states[y + dr]?.[x + dc];
          if (s === undefined || s === SHADED || seen[y + dr][x + dc]) continue;
          seen[y + dr][x + dc] = true;
          area.push([y + dr, x + dc]);
        }
      }
      out.push(area);
    }
  }
  return out;
}

/** Every clue in an unshaded cell is right, no shaded cells touch, the unshaded cells are one area. */
export function validateYajisanKazusan(canon: YajisanKazusanCanon, states: number[][]): boolean {
  if (rowsOf(canon) === 0 || colsOf(canon) === 0) return false;
  return (
    canon.cells.every((row, r) =>
      row.every((clue, c) => !clue || states[r][c] === SHADED || count(lineOf(states, r, c, clue.dir), SHADED) === clue.num)
    ) &&
    touchingShaded(states).length === 0 &&
    unshadedAreas(states).length === 1
  );
}

/**
 * Cells the player's marks already break (Errors: On), as "r,c": shaded cells that touch,
 * unshaded cells cut off from the largest area, and a wrong clue whose cell can't be shaded
 * any more (a dot, or a shaded neighbour). A wrong clue that could still be shaded isn't
 * marked: that it must be is for the player to find.
 */
export function brokenCells(canon: YajisanKazusanCanon, states: number[][]): Set<string> {
  const out = new Set<string>();
  const mark = ([r, c]: Cell) => out.add(`${r},${c}`);
  touchingShaded(states).forEach(mark);
  canon.cells.forEach((row, r) =>
    row.forEach((clue, c) => {
      if (!clue || states[r][c] === SHADED) return;
      if (states[r][c] !== DOT && !ORTHO.some(([dr, dc]) => states[r + dr]?.[c + dc] === SHADED)) return;
      const line = lineOf(states, r, c, clue.dir);
      if (count(line, SHADED) > clue.num || line.length - count(line, DOT) < clue.num) mark([r, c]);
    })
  );
  const areas = unshadedAreas(states);
  const largest = Math.max(...areas.map((a) => a.length));
  const main = areas.findIndex((a) => a.length === largest);
  areas.forEach((area, i) => {
    if (i !== main) area.forEach(mark);
  });
  return out;
}

/** Cells shaded or dotted, over all cells, 0-100. */
export function yajisanKazusanProgress(states: number[][]): number {
  const all = states.flat();
  return all.length === 0 ? 0 : (all.filter((s) => s !== UNSET).length / all.length) * 100;
}

/** Format problems: what the API's semanticChecks rejects. A board with any can't be saved. */
export function yajisanKazusanFormatProblems(canon: YajisanKazusanCanon): YajisanKazusanProblem[] {
  const cols = colsOf(canon);
  return canon.cells.flatMap((row, r) =>
    row.length === cols ? [] : [{ message: `Row ${r + 1} has ${row.length} cells, not ${cols}`, r, c: 0 }]
  );
}

/**
 * Misread warnings: suspicious but saveable once overridden. A number that is merely too big
 * for its line is part of the puzzle (its cell is shaded), so it isn't one.
 */
export function yajisanKazusanWarnings(canon: YajisanKazusanCanon): YajisanKazusanProblem[] {
  const longest = Math.max(rowsOf(canon), colsOf(canon));
  const out: YajisanKazusanProblem[] = [];
  canon.cells.forEach((row, r) =>
    row.forEach((clue, c) => {
      if (!clue) return;
      const name = `R${r + 1}C${c + 1}: ${clue.num}${ARROWS[clue.dir]}`;
      if (lineOf(canon.cells, r, c, clue.dir).length === 0) out.push({ message: `${name} points off the board`, r, c });
      else if (clue.num >= longest) out.push({ message: `${name} is too big for any line of the board`, r, c });
    })
  );
  if (canon.cells.every((row) => row.every((clue) => !clue))) out.unshift({ message: "No clues", r: 0, c: 0 });
  return out;
}
