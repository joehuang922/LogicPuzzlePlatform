import { ThreeWayRoadCanon } from "../types/canon";
import { BLACK, DOT, SHADED, UNSET, WHITE, circleCells, emptyStates, fromValues, toValues } from "./halfFullPaintRules";

// Three-way Road (type 56). Cell states and player values are Half-Full Paint's
// ("col,row" -> 1 shaded / 2 dot), and so are the circles (Kuralin's), as Tetro Chain K.
// Every cell that isn't shaded is white; ▽ cells are always white.
export { BLACK, DOT, SHADED, UNSET, WHITE, circleCells, emptyStates, fromValues, toValues };

export interface ThreeWayRoadProblem {
  message: string;
  r: number;
  c: number;
}

type Cell = [number, number];

const ORTHO: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function triangleSet(canon: ThreeWayRoadCanon): Set<string> {
  return new Set(canon.triangles.map(([r, c]) => `${r},${c}`));
}

/** The orthogonal neighbours of (r, c) on the board. */
export function neighbours(canon: ThreeWayRoadCanon, r: number, c: number): Cell[] {
  return ORTHO.map(([dr, dc]): Cell => [r + dr, c + dc]).filter(
    ([nr, nc]) => nr >= 0 && nr < canon.height && nc >= 0 && nc < canon.width
  );
}

/** White neighbours a white cell needs: 3 on a ▽, 2 elsewhere. */
export function degreeTarget(triangles: Set<string>, r: number, c: number): number {
  return triangles.has(`${r},${c}`) ? 3 : 2;
}

function circleHolds(color: number, shaded: number, n: number): boolean {
  if (color === BLACK) return 2 * shaded > n;
  if (color === WHITE) return 2 * shaded < n;
  return 2 * shaded === n;
}

/** Whether the white (not shaded) cells form one orthogonally connected group. */
export function whitesConnected(canon: ThreeWayRoadCanon, states: number[][]): boolean {
  const whites: Cell[] = [];
  for (let r = 0; r < canon.height; r++) for (let c = 0; c < canon.width; c++) if (states[r][c] !== SHADED) whites.push([r, c]);
  if (whites.length === 0) return false;
  const seen = new Set([`${whites[0][0]},${whites[0][1]}`]);
  const stack = [whites[0]];
  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    for (const [nr, nc] of neighbours(canon, r, c)) {
      const k = `${nr},${nc}`;
      if (states[nr][nc] !== SHADED && !seen.has(k)) {
        seen.add(k);
        stack.push([nr, nc]);
      }
    }
  }
  return seen.size === whites.length;
}

/** The top-left cells of 2x2 blocks where every cell passes `white`. */
function whiteBlocks(canon: ThreeWayRoadCanon, white: (r: number, c: number) => boolean): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r + 1 < canon.height; r++) {
    for (let c = 0; c + 1 < canon.width; c++) {
      if (white(r, c) && white(r + 1, c) && white(r, c + 1) && white(r + 1, c + 1)) out.push([r, c]);
    }
  }
  return out;
}

/** The five rules, every cell not shaded counting as white. */
export function validateThreeWayRoad(canon: ThreeWayRoadCanon, states: number[][]): boolean {
  const tri = triangleSet(canon);
  for (const [r, c] of canon.triangles) if (states[r]?.[c] === SHADED) return false;
  for (const k of canon.circles) {
    const cells = circleCells(canon, k.dr, k.dc);
    if (!circleHolds(k.color, cells.filter(([r, c]) => states[r][c] === SHADED).length, cells.length)) return false;
  }
  for (let r = 0; r < canon.height; r++) {
    for (let c = 0; c < canon.width; c++) {
      if (states[r][c] === SHADED) continue;
      const white = neighbours(canon, r, c).filter(([nr, nc]) => states[nr][nc] !== SHADED).length;
      if (white !== degreeTarget(tri, r, c)) return false;
    }
  }
  if (whiteBlocks(canon, (r, c) => states[r][c] !== SHADED).length > 0) return false;
  return whitesConnected(canon, states);
}

export interface Broken {
  circles: Set<number>; // index into canon.circles
  cells: Set<string>; // "r,c" of decided white cells with an impossible neighbour count, shaded ▽s, white 2x2s
}

/**
 * What the decided cells already break (Errors: On). Decided white: a dot or a ▽ (unless
 * shaded); decided black: shaded; unset non-▽ cells are open.
 */
export function brokenClues(canon: ThreeWayRoadCanon, states: number[][]): Broken {
  const tri = triangleSet(canon);
  const circles = new Set<number>();
  canon.circles.forEach((k, i) => {
    const cells = circleCells(canon, k.dr, k.dc);
    const n = cells.length;
    const on = cells.filter(([r, c]) => states[r][c] === SHADED).length;
    const off = cells.filter(([r, c]) => states[r][c] !== SHADED && (states[r][c] === DOT || tri.has(`${r},${c}`))).length;
    const ok = k.color === BLACK ? 2 * (n - off) > n : k.color === WHITE ? 2 * on < n : 2 * on <= n && 2 * off <= n;
    if (!ok) circles.add(i);
  });
  const white = (r: number, c: number) => states[r][c] === DOT || (tri.has(`${r},${c}`) && states[r][c] !== SHADED);
  const open = (r: number, c: number) => states[r][c] === UNSET && !tri.has(`${r},${c}`);
  const cells = new Set<string>();
  for (let r = 0; r < canon.height; r++) {
    for (let c = 0; c < canon.width; c++) {
      if (tri.has(`${r},${c}`) && states[r][c] === SHADED) {
        cells.add(`${r},${c}`);
        continue;
      }
      if (!white(r, c)) continue;
      const ns = neighbours(canon, r, c);
      const w = ns.filter(([nr, nc]) => white(nr, nc)).length;
      const u = ns.filter(([nr, nc]) => open(nr, nc)).length;
      const target = degreeTarget(tri, r, c);
      if (w > target || w + u < target) cells.add(`${r},${c}`);
    }
  }
  for (const [r, c] of whiteBlocks(canon, white)) {
    for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]]) cells.add(`${r + dr},${c + dc}`);
  }
  return { circles, cells };
}

/** Non-▽ cells shaded or dotted, over all non-▽ cells, 0-100. */
export function threeWayRoadProgress(canon: ThreeWayRoadCanon, states: number[][]): number {
  const tri = triangleSet(canon);
  let total = 0;
  let decided = 0;
  for (let r = 0; r < canon.height; r++) {
    for (let c = 0; c < canon.width; c++) {
      if (tri.has(`${r},${c}`)) continue;
      total++;
      if (states[r][c] !== UNSET) decided++;
    }
  }
  return total === 0 ? 0 : (decided / total) * 100;
}

/** Format problems: what the API's semanticChecks rejects. A board with any can't be saved. */
export function threeWayRoadFormatProblems(canon: ThreeWayRoadCanon): ThreeWayRoadProblem[] {
  const { width: cols, height: rows } = canon;
  const problems: ThreeWayRoadProblem[] = [];
  const clamp = (r: number, c: number) => ({
    r: Math.max(0, Math.min(rows - 1, r)),
    c: Math.max(0, Math.min(cols - 1, c)),
  });
  const cells = new Set<string>();
  for (const [r, c] of canon.triangles) {
    if (r < 0 || c < 0 || r >= rows || c >= cols) {
      problems.push({ message: `Triangle at R${r + 1}C${c + 1} is outside the grid`, ...clamp(r, c) });
    }
    const key = `${r},${c}`;
    if (cells.has(key)) problems.push({ message: `Two triangles at R${r + 1}C${c + 1}`, ...clamp(r, c) });
    cells.add(key);
  }
  const seen = new Set<string>();
  for (const { dr, dc } of canon.circles) {
    const at = clamp(Math.floor((dr - 1) / 2), Math.floor((dc - 1) / 2));
    if (dr < 1 || dc < 1 || dr > 2 * rows - 1 || dc > 2 * cols - 1) {
      problems.push({ message: `Circle at (${dr},${dc}) is outside the grid`, ...at });
    } else if (dr % 2 === 1 && dc % 2 === 1) {
      problems.push({ message: `Circle at (${dr},${dc}) is at a cell centre`, ...at });
    }
    const key = `${dr},${dc}`;
    if (seen.has(key)) problems.push({ message: `Two circles at (${dr},${dc})`, ...at });
    seen.add(key);
  }
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function threeWayRoadWarnings(canon: ThreeWayRoadCanon): ThreeWayRoadProblem[] {
  const out: ThreeWayRoadProblem[] = [];
  if (canon.triangles.length === 0 && canon.circles.length === 0) out.push({ message: "No clues", r: 0, c: 0 });
  for (const [r, c] of canon.triangles) {
    if ((r === 0 || r === canon.height - 1) && (c === 0 || c === canon.width - 1)) {
      out.push({ message: `Triangle at R${r + 1}C${c + 1} is in a corner (it can never have 3 white neighbours)`, r, c });
    }
  }
  return out;
}
