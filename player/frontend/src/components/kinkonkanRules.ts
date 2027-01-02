import { CountryRoadCanon, KinkonkanCanon } from "../types/canon";
import { computeRooms } from "./countryRoadRules";

// What a cell holds (player values "c:r,c"; the answer keeps mirrors and dots apart).
export const EMPTY = 0;
export const SLASH = 1; // "/"
export const BACKSLASH = 2; // "\"
export const DOT = 3; // • no mirror here

export const SIDES = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof SIDES)[number];

/** A place outside the border, next to column or row `index`. */
export interface Slot {
  side: Side;
  index: number;
}

export const slotKey = (s: Slot): string => `${s.side}:${s.index}`;

const CLUE = /^([A-Z])(\d{1,2})$/;

export function dims(canon: KinkonkanCanon): { rows: number; cols: number } {
  return { rows: canon.clues.left.length, cols: canon.clues.top.length };
}

/** The walls as Country Road's canon, for its grid drawing and room finding. */
export function wallsOf(canon: KinkonkanCanon): CountryRoadCanon {
  const { rows, cols } = dims(canon);
  return { cells: Array.from({ length: rows }, () => Array<number>(cols).fill(0)), grids: canon.grids };
}

export function parseClue(text: string): { letter: string; count: number } | null {
  const m = CLUE.exec(text);
  return m ? { letter: m[1], count: Number(m[2]) } : null;
}

export interface Clue extends Slot {
  letter: string;
  count: number;
}

/** The readable clues, clockwise from the top left. */
export function cluesOf(canon: KinkonkanCanon): Clue[] {
  return SIDES.flatMap((side) =>
    canon.clues[side].flatMap((text, index): Clue[] => {
      const clue = parseClue(text);
      return clue ? [{ side, index, ...clue }] : [];
    })
  );
}

export function fromValues(rows: number, cols: number, values: Record<string, number>): number[][] {
  const cells = Array.from({ length: rows }, () => Array<number>(cols).fill(EMPTY));
  for (const [key, val] of Object.entries(values)) {
    if (!key.startsWith("c:")) continue;
    const [r, c] = key.slice(2).split(",").map(Number);
    if (cells[r]?.[c] !== undefined && (val === SLASH || val === BACKSLASH || val === DOT)) cells[r][c] = val;
  }
  return cells;
}

export function toValues(cells: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  cells.forEach((row, r) => row.forEach((x, c) => x !== EMPTY && (values[`c:${r},${c}`] = x)));
  return values;
}

const isMirror = (x: number): boolean => x === SLASH || x === BACKSLASH;

/** Light sent into the grid from a slot. */
export interface Light {
  /** The cells it passes, in order; one can come twice. */
  cells: [number, number][];
  /** Reflections on the way. */
  count: number;
  /** Where it leaves, or null when `stop` ended it. */
  exit: Slot | null;
}

/**
 * Follows light from a slot through the mirrors. It always leaves the grid: its way is the same
 * both ways round, so it can't fall into a ring. With `stop`, it ends at the first cell for
 * which that holds.
 */
export function traceLight(cells: number[][], from: Slot, stop?: (r: number, c: number) => boolean): Light {
  const rows = cells.length;
  const cols = cells[0].length;
  let [r, c, dr, dc] = {
    top: [0, from.index, 1, 0],
    bottom: [rows - 1, from.index, -1, 0],
    left: [from.index, 0, 0, 1],
    right: [from.index, cols - 1, 0, -1],
  }[from.side];
  const path: [number, number][] = [];
  let count = 0;
  while (r >= 0 && r < rows && c >= 0 && c < cols) {
    if (stop?.(r, c)) return { cells: path, count, exit: null };
    path.push([r, c]);
    if (cells[r][c] === SLASH) [dr, dc] = [-dc, -dr];
    else if (cells[r][c] === BACKSLASH) [dr, dc] = [dc, dr];
    if (isMirror(cells[r][c])) count++;
    r += dr;
    c += dc;
  }
  const exit: Slot =
    r < 0 ? { side: "top", index: c } : r >= rows ? { side: "bottom", index: c } : c < 0 ? { side: "left", index: r } : { side: "right", index: r };
  return { cells: path, count, exit };
}

/** The light of one clue for the Light switch. */
export interface ClueLight {
  letter: string;
  from: Slot;
  exit: Slot;
  cells: [number, number][];
  count: number;
  /** It comes out at the other clue with its letter. */
  joined: boolean;
  /** Another letter's light runs the same way backwards and is drawn below this one. */
  second: boolean;
}

/** Every clue's light with the mirrors so far; once for a letter whose two clues are joined. */
export function clueLights(canon: KinkonkanCanon, cells: number[][], letter?: string | null): ClueLight[] {
  const clues = cluesOf(canon);
  const at = new Map(clues.map((clue) => [slotKey(clue), clue.letter]));
  const out: ClueLight[] = [];
  for (const clue of clues) {
    if (letter && clue.letter !== letter) continue;
    const { cells: path, count, exit } = traceLight(cells, clue);
    const joined = at.get(slotKey(exit!)) === clue.letter;
    const back = out.some((other) => slotKey(other.from) === slotKey(exit!));
    if (joined && back) continue;
    out.push({ letter: clue.letter, from: { side: clue.side, index: clue.index }, exit: exit!, cells: path, count, joined, second: back });
  }
  return out;
}

/** The mirrors in each room. */
function roomMirrors(canon: KinkonkanCanon, cells: number[][]): { ids: number[][]; mirrors: number[] } {
  const { ids, count } = computeRooms(wallsOf(canon));
  const mirrors = Array<number>(count).fill(0);
  ids.forEach((row, r) => row.forEach((id, c) => isMirror(cells[r][c]) && mirrors[id]++));
  return { ids, mirrors };
}

/** One mirror in every room, and every clue's light reaches its twin in its number of turns. */
export function validateKinkonkan(canon: KinkonkanCanon, cells: number[][]): boolean {
  const { rows, cols } = dims(canon);
  if (rows === 0 || cols === 0) return false;
  if (roomMirrors(canon, cells).mirrors.some((n) => n !== 1)) return false;
  const clues = cluesOf(canon);
  const at = new Map(clues.map((clue) => [slotKey(clue), clue.letter]));
  return clues.every((clue) => {
    const { count, exit } = traceLight(cells, clue);
    return count === clue.count && at.get(slotKey(exit!)) === clue.letter;
  });
}

export interface Broken {
  cells: Set<string>; // "r,c" of mirrors sharing a room, and of the dots of a room with no cell left
  clues: Set<string>; // "side:index"
}

/**
 * What the decided cells already break (Errors: On). A cell is decided when it has a mirror or a
 * dot, or its room has a mirror. Light counts as far as it runs through decided cells.
 */
export function brokenClues(canon: KinkonkanCanon, cells: number[][]): Broken {
  const { ids, mirrors } = roomMirrors(canon, cells);
  const open = Array<number>(mirrors.length).fill(0);
  ids.forEach((row, r) => row.forEach((id, c) => cells[r][c] !== DOT && open[id]++));
  const bad = new Set<string>();
  ids.forEach((row, r) =>
    row.forEach((id, c) => {
      if (open[id] === 0 || (mirrors[id] > 1 && isMirror(cells[r][c]))) bad.add(`${r},${c}`);
    })
  );
  const clues = cluesOf(canon);
  const at = new Map(clues.map((clue) => [slotKey(clue), clue.letter]));
  const undecided = (r: number, c: number) => cells[r][c] === EMPTY && mirrors[ids[r][c]] === 0;
  const wrong = clues.filter((clue) => {
    const { count, exit } = traceLight(cells, clue, undecided);
    if (count > clue.count) return true;
    return exit !== null && (count !== clue.count || at.get(slotKey(exit)) !== clue.letter);
  });
  return { cells: bad, clues: new Set(wrong.map(slotKey)) };
}

/** Rooms with exactly one mirror, over all rooms, 0-100. */
export function kinkonkanProgress(canon: KinkonkanCanon, cells: number[][]): number {
  const { mirrors } = roomMirrors(canon, cells);
  return mirrors.length === 0 ? 0 : (mirrors.filter((n) => n === 1).length / mirrors.length) * 100;
}

export interface KinkonkanProblem {
  message: string;
  /** What to mark: "r,c" cells and "side:index" slots. */
  at: string[];
}

const SIDE_NAMES: Record<Side, string> = { top: "above column", right: "right of row", bottom: "below column", left: "left of row" };

/** Format problems: what the API's semanticChecks rejects. A board with any can't be saved. */
export function kinkonkanFormatProblems(canon: KinkonkanCanon): KinkonkanProblem[] {
  const { rows, cols } = dims(canon);
  const { h, v } = canon.grids;
  if (rows === 0 || cols === 0 || canon.clues.right.length !== rows || canon.clues.bottom.length !== cols) {
    return [{ message: "Clues on opposite sides differ in length", at: [] }];
  }
  const fits = (g: number[][], height: number, width: number) => g.length === height && g.every((line) => line.length === width);
  if (!fits(h, rows - 1, cols) || !fits(v, rows, cols - 1)) {
    return [{ message: `Walls don't match the ${cols}x${rows} grid`, at: [] }];
  }
  const problems: KinkonkanProblem[] = [];
  const { ids } = computeRooms(wallsOf(canon));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r < rows - 1 && h[r][c] === 1 && ids[r][c] === ids[r + 1][c]) || (c < cols - 1 && v[r][c] === 1 && ids[r][c] === ids[r][c + 1])) {
        problems.push({ message: `Wall at R${r + 1}C${c + 1} doesn't close off a room`, at: [`${r},${c}`] });
      }
    }
  }
  for (const side of SIDES) {
    canon.clues[side].forEach((text, index) => {
      if (text !== "" && !parseClue(text)) {
        problems.push({ message: `"${text}" ${SIDE_NAMES[side]} ${index + 1} isn't a letter and a number`, at: [`${side}:${index}`] });
      }
    });
  }
  const byLetter = new Map<string, Clue[]>();
  for (const clue of cluesOf(canon)) byLetter.set(clue.letter, [...(byLetter.get(clue.letter) ?? []), clue]);
  for (const [letter, clues] of [...byLetter].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const at = clues.map(slotKey);
    if (clues.length !== 2) {
      problems.push({ message: `Letter ${letter} appears ${clues.length === 1 ? "once" : `${clues.length} times`}, not twice`, at });
    } else if (clues[0].count !== clues[1].count) {
      problems.push({ message: `Letter ${letter} has two numbers, ${clues[0].count} and ${clues[1].count}`, at });
    }
  }
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function kinkonkanWarnings(canon: KinkonkanCanon): KinkonkanProblem[] {
  const warnings: KinkonkanProblem[] = [];
  const letters = [...new Set(cluesOf(canon).map((clue) => clue.letter))].sort();
  if (letters.length === 0) warnings.push({ message: "No clues", at: [] });
  const skipped = letters.length === 0 ? [] : lettersUpTo(letters[letters.length - 1]).filter((x) => !letters.includes(x));
  if (skipped.length > 0) warnings.push({ message: `No clue uses ${skipped.join(", ")}`, at: [] });
  if (computeRooms(wallsOf(canon)).count <= 1) warnings.push({ message: "Only one room", at: [] });
  return warnings;
}

const lettersUpTo = (last: string): string[] =>
  Array.from({ length: last.charCodeAt(0) - 64 }, (_, i) => String.fromCharCode(65 + i));
