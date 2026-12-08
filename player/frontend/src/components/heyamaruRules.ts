import { HeyamaruCanon } from "../types/canon";

// Cell states: 0 = unset, 1 = ○ (counts 1), 2 = ◎ (counts 2), 3 = dot (no circle).
export const UNSET = 0;
export const SINGLE = 1;
export const DOUBLE = 2;
export const DOT = 3;
export const STATE_COUNT = 4;

const circled = (s: number) => s === SINGLE || s === DOUBLE;
const weight = (s: number) => (circled(s) ? s : 0);

/** Room index per cell (-1 where no room covers it). */
export function roomIds(canon: HeyamaruCanon): number[][] {
  const ids = Array.from({ length: canon.height }, () => Array<number>(canon.width).fill(-1));
  canon.rooms.forEach((room, id) => {
    for (let r = room.r; r < room.r + room.h; r++) {
      for (let c = room.c; c < room.c + room.w; c++) {
        if (r >= 0 && r < canon.height && c >= 0 && c < canon.width) ids[r][c] = id;
      }
    }
  });
  return ids;
}

/** A states grid from "col,row" user values. */
export function fromValues(canon: HeyamaruCanon, values: Record<string, number>): number[][] {
  const states = Array.from({ length: canon.height }, () => Array<number>(canon.width).fill(UNSET));
  for (const [key, val] of Object.entries(values)) {
    const [c, r] = key.split(",").map(Number);
    if (r >= 0 && r < canon.height && c >= 0 && c < canon.width && val >= 0 && val < STATE_COUNT) states[r][c] = val;
  }
  return states;
}

/** "col,row" user values from a states grid; unset cells are left out. */
export function toValues(states: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  states.forEach((row, r) => row.forEach((s, c) => { if (s !== UNSET) values[`${c},${r}`] = s; }));
  return values;
}

/** The next state on a tap: forward unset → ○ → ◎ → dot → unset, or backward. */
export function cycleState(state: number, dir: 1 | -1): number {
  return (state + dir + STATE_COUNT) % STATE_COUNT;
}

/** Every row and every column, as cell lists in order. */
function lines(height: number, width: number): [number, number][][] {
  const out: [number, number][][] = [];
  for (let r = 0; r < height; r++) out.push(Array.from({ length: width }, (_, c) => [r, c] as [number, number]));
  for (let c = 0; c < width; c++) out.push(Array.from({ length: height }, (_, r) => [r, c] as [number, number]));
  return out;
}

export interface HeyamaruErrors {
  /** Rooms (indexes into canon.rooms) whose clue is already broken. */
  rooms: Set<number>;
  /** Circled cells, "r,c", that touch another circle or see a ◎ with no ○ between. */
  cells: Set<string>;
}

/**
 * What "Errors On" marks: a clue whose room is over its number, or full (no unset cell)
 * and not at it; touching circles; two ◎ in a line with no ○ between. Connectivity is
 * only checked for completion.
 */
export function heyamaruErrors(canon: HeyamaruCanon, states: number[][]): HeyamaruErrors {
  const ids = roomIds(canon);
  const total = new Array(canon.rooms.length).fill(0);
  const open = new Array(canon.rooms.length).fill(false);
  for (let r = 0; r < canon.height; r++) {
    for (let c = 0; c < canon.width; c++) {
      const id = ids[r][c];
      if (id < 0) continue;
      total[id] += weight(states[r][c]);
      if (states[r][c] === UNSET) open[id] = true;
    }
  }
  const rooms = new Set<number>();
  canon.rooms.forEach((room, id) => {
    if (room.clue == null) return;
    if (total[id] > room.clue || (!open[id] && total[id] !== room.clue)) rooms.add(id);
  });

  const cells = new Set<string>();
  for (let r = 0; r < canon.height; r++) {
    for (let c = 0; c < canon.width; c++) {
      if (!circled(states[r][c])) continue;
      if (c + 1 < canon.width && circled(states[r][c + 1])) { cells.add(`${r},${c}`); cells.add(`${r},${c + 1}`); }
      if (r + 1 < canon.height && circled(states[r + 1][c])) { cells.add(`${r},${c}`); cells.add(`${r + 1},${c}`); }
    }
  }
  for (const line of lines(canon.height, canon.width)) {
    let lastDouble: [number, number] | null = null;
    for (const [r, c] of line) {
      const s = states[r][c];
      if (s === SINGLE) lastDouble = null;
      else if (s === DOUBLE) {
        if (lastDouble) { cells.add(`${lastDouble[0]},${lastDouble[1]}`); cells.add(`${r},${c}`); }
        lastDouble = [r, c];
      }
    }
  }
  return { rooms, cells };
}

/** True when the cells without a circle form one orthogonally connected region. */
export function openCellsConnected(states: number[][]): boolean {
  const height = states.length;
  const width = height ? states[0].length : 0;
  const open: [number, number][] = [];
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) if (!circled(states[r][c])) open.push([r, c]);
  if (open.length === 0) return false;
  const seen = Array.from({ length: height }, () => Array<boolean>(width).fill(false));
  const stack = [open[0]];
  seen[open[0][0]][open[0][1]] = true;
  let count = 0;
  while (stack.length) {
    const [r, c] = stack.pop()!;
    count++;
    for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      if (nr >= 0 && nr < height && nc >= 0 && nc < width && !seen[nr][nc] && !circled(states[nr][nc])) {
        seen[nr][nc] = true;
        stack.push([nr, nc]);
      }
    }
  }
  return count === open.length;
}

/** True when the circles solve the board. Unset and dot cells both count as no circle. */
export function validateHeyamaru(canon: HeyamaruCanon, states: number[][]): boolean {
  const ids = roomIds(canon);
  const total = new Array(canon.rooms.length).fill(0);
  for (let r = 0; r < canon.height; r++) {
    for (let c = 0; c < canon.width; c++) if (ids[r][c] >= 0) total[ids[r][c]] += weight(states[r][c]);
  }
  if (canon.rooms.some((room, id) => room.clue != null && total[id] !== room.clue)) return false;
  // A full room's mismatch is covered above; what's left is adjacency and the ◎ rule.
  const filled = states.map((row) => row.map((s) => (s === UNSET ? DOT : s)));
  if (heyamaruErrors(canon, filled).cells.size > 0) return false;
  return openCellsConnected(states);
}

/** Percentage of cells the player has decided (○, ◎ or dot). */
export function heyamaruProgress(canon: HeyamaruCanon, values: Record<string, number>): number {
  const total = canon.width * canon.height;
  if (total < 1) return 0;
  const states = fromValues(canon, values);
  const decided = states.flat().filter((s) => s !== UNSET).length;
  return (decided / total) * 100;
}
