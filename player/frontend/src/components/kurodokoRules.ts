import { KurodokoCanon } from "../types/canon";

// Kurodoko (type 73). Cell states: 0 unset, 1 shaded, 2 dot (marked unshaded). Clue cells
// are never shaded: `fromValues` leaves them unset and `toValues` leaves them out, so player
// values ("col,row" -> 1 / 2) only hold the cells the player decided.

export const UNSET = 0;
export const SHADED = 1;
export const DOT = 2;

export type Cell = [number, number];

export interface KurodokoProblem {
  message: string;
  r: number;
  c: number;
}

const ORTHO: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function rowsOf(canon: KurodokoCanon): number {
  return canon.cells.length;
}

export function colsOf(canon: KurodokoCanon): number {
  return canon.cells[0]?.length ?? 0;
}

export function isClue(canon: KurodokoCanon, r: number, c: number): boolean {
  return (canon.cells[r]?.[c] ?? 0) > 0;
}

export function fromValues(canon: KurodokoCanon, values: Record<string, number>): number[][] {
  const states = canon.cells.map((row) => row.map(() => UNSET));
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  for (const [key, v] of Object.entries(values)) {
    const [c, r] = key.split(",").map(Number);
    if (!Number.isInteger(r) || !Number.isInteger(c)) continue;
    if (r < 0 || r >= rows || c < 0 || c >= cols || isClue(canon, r, c)) continue;
    if (v === SHADED || v === DOT) states[r][c] = v;
  }
  return states;
}

export function toValues(canon: KurodokoCanon, states: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  states.forEach((row, r) =>
    row.forEach((s, c) => {
      if (!isClue(canon, r, c) && (s === SHADED || s === DOT)) values[`${c},${r}`] = s;
    })
  );
  return values;
}

/** How many cells (r, c) sees, itself included: straight each way while `open` holds. */
export function seenFrom(states: number[][], r: number, c: number, open: (r: number, c: number) => boolean): number {
  let n = 1;
  for (const [dr, dc] of ORTHO) {
    for (let y = r + dr, x = c + dc; states[y]?.[x] !== undefined && open(y, x); y += dr, x += dc) n++;
  }
  return n;
}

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

/** Clue cells count as unshaded whatever `states` says. */
function withoutClues(canon: KurodokoCanon, states: number[][]): number[][] {
  return states.map((row, r) => row.map((s, c) => (isClue(canon, r, c) ? UNSET : s)));
}

/** Every number sees that many cells, no shaded cells touch, the unshaded cells are one area. */
export function validateKurodoko(canon: KurodokoCanon, states: number[][]): boolean {
  if (rowsOf(canon) === 0 || colsOf(canon) === 0) return false;
  const s = withoutClues(canon, states);
  const open = (r: number, c: number) => s[r][c] !== SHADED;
  return (
    canon.cells.every((row, r) => row.every((v, c) => v <= 0 || seenFrom(s, r, c, open) === v)) &&
    touchingShaded(s).length === 0 &&
    unshadedAreas(s).length === 1
  );
}

/**
 * Cells the player's marks already break (Errors: On), as "r,c": shaded cells that touch, a
 * clue that can't reach its number any more or is past it over dots and clues alone, and
 * unshaded cells cut off from the largest area.
 */
export function brokenCells(canon: KurodokoCanon, states: number[][]): Set<string> {
  const s = withoutClues(canon, states);
  const out = new Set<string>();
  const mark = ([r, c]: Cell) => out.add(`${r},${c}`);
  touchingShaded(s).forEach(mark);
  const open = (r: number, c: number) => s[r][c] !== SHADED;
  const surelyOpen = (r: number, c: number) => s[r][c] === DOT || isClue(canon, r, c);
  canon.cells.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v > 0 && (seenFrom(s, r, c, open) < v || seenFrom(s, r, c, surelyOpen) > v)) mark([r, c]);
    })
  );
  const areas = unshadedAreas(s);
  const largest = Math.max(...areas.map((a) => a.length));
  const main = areas.findIndex((a) => a.length === largest);
  areas.forEach((area, i) => {
    if (i !== main) area.forEach(mark);
  });
  return out;
}

/** Cells without a number shaded or dotted, over all cells without a number, 0-100. */
export function kurodokoProgress(canon: KurodokoCanon, states: number[][]): number {
  let total = 0;
  let decided = 0;
  states.forEach((row, r) =>
    row.forEach((v, c) => {
      if (isClue(canon, r, c)) return;
      total++;
      if (v === SHADED || v === DOT) decided++;
    })
  );
  return total === 0 ? 0 : (decided / total) * 100;
}

/** Format problems: what the API's semanticChecks rejects. A board with any can't be saved. */
export function kurodokoFormatProblems(canon: KurodokoCanon): KurodokoProblem[] {
  const problems: KurodokoProblem[] = [];
  const cols = colsOf(canon);
  canon.cells.forEach((row, r) => {
    if (row.length !== cols) problems.push({ message: `Row ${r + 1} has ${row.length} cells, not ${cols}`, r, c: 0 });
    row.forEach((v, c) => {
      if (!Number.isInteger(v) || v < 0) problems.push({ message: `R${r + 1}C${c + 1}: ${v} is not a clue`, r, c });
    });
  });
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function kurodokoWarnings(canon: KurodokoCanon): KurodokoProblem[] {
  const most = rowsOf(canon) + colsOf(canon) - 1;
  const out: KurodokoProblem[] = [];
  let count = 0;
  canon.cells.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v <= 0) return;
      count++;
      if (v === 1) out.push({ message: `R${r + 1}C${c + 1}: a 1 would be cut off from the other cells`, r, c });
      if (v > most) out.push({ message: `R${r + 1}C${c + 1}: ${v} is more than the ${most} cells it can see`, r, c });
    })
  );
  if (count === 0) out.unshift({ message: "No clues", r: 0, c: 0 });
  return out;
}
