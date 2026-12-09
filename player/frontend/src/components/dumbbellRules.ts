import { DumbbellCanon } from "../types/canon";
import { CountryRoadProblem, computeRooms, countryRoadFormatProblems, dims } from "./countryRoadRules";

// Dumbbell (type 57). The board is Country Road's (rooms by walls, one number per room at
// most); the player places dumbbells: two circles joined by a straight bar, 3+ cells long.
// Player values: "d:r1,c1,r2,c2" -> 1 (a dumbbell, ends in row-major order), "x:r,c" -> 1
// (a × mark).
export { computeRooms, dims };

export type Dumbbell = [number, number, number, number];
export type DumbbellProblem = CountryRoadProblem;

const ORTHO: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** The dumbbell with its ends in row-major order. */
export function normalize([r1, c1, r2, c2]: Dumbbell): Dumbbell {
  return r1 < r2 || (r1 === r2 && c1 <= c2) ? [r1, c1, r2, c2] : [r2, c2, r1, c1];
}

export function dumbbellKey(d: Dumbbell): string {
  return `d:${normalize(d).join(",")}`;
}

/** The cells a dumbbell covers, ends included, or null when it isn't straight and 3+ long. */
export function dumbbellCells([r1, c1, r2, c2]: Dumbbell): [number, number][] | null {
  if (r1 !== r2 && c1 !== c2) return null;
  const n = Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2)) + 1;
  if (n < 3) return null;
  const sr = Math.sign(r2 - r1);
  const sc = Math.sign(c2 - c1);
  return Array.from({ length: n }, (_, i): [number, number] => [r1 + sr * i, c1 + sc * i]);
}

function inBoard(rows: number, cols: number, r: number, c: number): boolean {
  return r >= 0 && r < rows && c >= 0 && c < cols;
}

export function emptyMarks(rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () => Array<number>(cols).fill(0));
}

/** Dumbbells and marks held in player values. */
export function fromValues(
  rows: number,
  cols: number,
  values: Record<string, number>
): { dumbbells: Dumbbell[]; marks: number[][] } {
  const dumbbells: Dumbbell[] = [];
  const marks = emptyMarks(rows, cols);
  const seen = new Set<string>();
  for (const [key, v] of Object.entries(values)) {
    if (v !== 1) continue;
    const nums = key.slice(2).split(",").map(Number);
    if (!nums.every(Number.isInteger)) continue;
    if (key.startsWith("d:") && nums.length === 4) {
      const d = normalize(nums as Dumbbell);
      if (!inBoard(rows, cols, d[0], d[1]) || !inBoard(rows, cols, d[2], d[3])) continue;
      const k = dumbbellKey(d);
      if (seen.has(k)) continue;
      seen.add(k);
      dumbbells.push(d);
    } else if (key.startsWith("x:") && nums.length === 2 && inBoard(rows, cols, nums[0], nums[1])) {
      marks[nums[0]][nums[1]] = 1;
    }
  }
  dumbbells.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
  return { dumbbells, marks };
}

export function toValues(dumbbells: Dumbbell[], marks: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  for (const d of dumbbells) values[dumbbellKey(d)] = 1;
  marks.forEach((row, r) => row.forEach((m, c) => m === 1 && (values[`x:${r},${c}`] = 1)));
  return values;
}

/** Place [d], first removing every dumbbell it would overlap. No-op for an invalid one. */
export function placeDumbbell(dumbbells: Dumbbell[], d: Dumbbell): Dumbbell[] {
  const cells = dumbbellCells(d);
  if (!cells) return dumbbells;
  const keys = new Set(cells.map(([r, c]) => `${r},${c}`));
  const kept = dumbbells.filter((o) => !(dumbbellCells(o) ?? []).some(([r, c]) => keys.has(`${r},${c}`)));
  return [...kept, normalize(d)].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
}

/** The dumbbell covering (r, c), if any (the first, when several overlap). */
export function dumbbellAt(dumbbells: Dumbbell[], r: number, c: number): Dumbbell | null {
  return dumbbells.find((d) => (dumbbellCells(d) ?? []).some(([dr, dc]) => dr === r && dc === c)) ?? null;
}

/** Every room's clue (0 = none). */
function roomClues(canon: DumbbellCanon, ids: number[][], count: number): number[] {
  const clue = Array<number>(count).fill(0);
  canon.cells.forEach((row, r) => row.forEach((n, c) => n > 0 && (clue[ids[r][c]] = n)));
  return clue;
}

/** The four rules. */
export function validateDumbbell(canon: DumbbellCanon, dumbbells: Dumbbell[]): boolean {
  const { rows, cols } = dims(canon);
  const { ids, count } = computeRooms(canon);
  const clue = roomClues(canon, ids, count);
  if (dumbbells.length !== count) return false;
  const covered = new Set<string>();
  const ends = new Set<string>();
  const roomUsed = new Set<number>();
  for (const d of dumbbells) {
    const cells = dumbbellCells(d);
    if (!cells || !cells.every(([r, c]) => inBoard(rows, cols, r, c))) return false;
    for (const [r, c] of cells) {
      const k = `${r},${c}`;
      if (covered.has(k)) return false;
      covered.add(k);
    }
    const room = ids[d[0]][d[1]];
    if (ids[d[2]][d[3]] !== room || roomUsed.has(room)) return false;
    roomUsed.add(room);
    if (clue[room] > 0 && cells.length !== clue[room]) return false;
    ends.add(`${d[0]},${d[1]}`);
    ends.add(`${d[2]},${d[3]}`);
  }
  for (const k of ends) {
    const [r, c] = k.split(",").map(Number);
    if (ORTHO.some(([dr, dc]) => ends.has(`${r + dr},${c + dc}`))) return false;
  }
  return roomUsed.size === count;
}

export interface Broken {
  rooms: Set<number>; // more than two circles, or two from different dumbbells
  numbers: Set<string>; // "r,c" of numbers whose room's dumbbell has the wrong length
  circles: Set<string>; // "r,c" of circles next to another circle
  cells: Set<string>; // "r,c" covered by two dumbbells
}

/** What the placed dumbbells already break (Errors: On). */
export function brokenClues(canon: DumbbellCanon, dumbbells: Dumbbell[]): Broken {
  const { ids, count } = computeRooms(canon);
  const clue = roomClues(canon, ids, count);
  const rooms = new Set<number>();
  const numbers = new Set<string>();
  const circles = new Set<string>();
  const cells = new Set<string>();
  const inRoom: number[][] = Array.from({ length: count }, () => []); // dumbbell index per end
  const coverCount = new Map<string, number>();
  const ends = new Set<string>();
  dumbbells.forEach((d, i) => {
    for (const [r, c] of dumbbellCells(d) ?? []) {
      const k = `${r},${c}`;
      coverCount.set(k, (coverCount.get(k) ?? 0) + 1);
    }
    for (const [r, c] of [[d[0], d[1]], [d[2], d[3]]]) {
      if (ids[r]?.[c] === undefined) continue;
      inRoom[ids[r][c]].push(i);
      ends.add(`${r},${c}`);
    }
  });
  for (const [k, n] of coverCount) if (n > 1) cells.add(k);
  inRoom.forEach((list, room) => {
    if (list.length > 2 || (list.length === 2 && list[0] !== list[1])) rooms.add(room);
    if (list.length === 2 && list[0] === list[1] && clue[room] > 0) {
      const len = dumbbellCells(dumbbells[list[0]])?.length ?? 0;
      if (len !== clue[room]) {
        canon.cells.forEach((row, r) => row.forEach((n, c) => n > 0 && ids[r][c] === room && numbers.add(`${r},${c}`)));
      }
    }
  });
  for (const k of ends) {
    const [r, c] = k.split(",").map(Number);
    if (ORTHO.some(([dr, dc]) => ends.has(`${r + dr},${c + dc}`))) circles.add(k);
  }
  return { rooms, numbers, circles, cells };
}

/** Rooms holding exactly two circles, over all rooms, 0-100. */
export function dumbbellProgress(canon: DumbbellCanon, dumbbells: Dumbbell[]): number {
  const { ids, count } = computeRooms(canon);
  if (count === 0) return 0;
  const n = Array<number>(count).fill(0);
  for (const d of dumbbells) {
    for (const [r, c] of [[d[0], d[1]], [d[2], d[3]]]) {
      if (ids[r]?.[c] !== undefined) n[ids[r][c]]++;
    }
  }
  return (n.filter((x) => x === 2).length / count) * 100;
}

/** Format problems: Country Road's (walls fit and close rooms, one number per room). */
export function dumbbellFormatProblems(canon: DumbbellCanon): DumbbellProblem[] {
  return countryRoadFormatProblems(canon);
}

/** Misread warnings: suspicious but saveable once overridden. */
export function dumbbellWarnings(canon: DumbbellCanon): DumbbellProblem[] {
  const { rows, cols } = dims(canon);
  const { ids, count } = computeRooms(canon);
  const warnings: DumbbellProblem[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n = canon.cells[r][c];
      if (n > 0 && n < 3) warnings.push({ message: `Number ${n} at R${r + 1}C${c + 1} is under 3 (a dumbbell covers 3+ cells)`, r, c });
      else if (n > Math.max(rows, cols)) {
        warnings.push({ message: `Number ${n} at R${r + 1}C${c + 1} is longer than the board`, r, c });
      }
    }
  }
  const members: [number, number][][] = Array.from({ length: count }, () => []);
  ids.forEach((row, r) => row.forEach((id, c) => members[id].push([r, c])));
  members.forEach((cells) => {
    const fits = cells.some(([r1, c1]) =>
      cells.some(([r2, c2]) => (r1 === r2 && Math.abs(c1 - c2) >= 2) || (c1 === c2 && Math.abs(r1 - r2) >= 2))
    );
    if (!fits) {
      const [r, c] = cells[0];
      warnings.push({ message: `The room at R${r + 1}C${c + 1} can't hold a dumbbell's two ends`, r, c });
    }
  });
  return warnings;
}
