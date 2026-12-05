import { CellValues } from "../../types";
import { cellLabel } from "../sudoku/board";
import { Geometry, UnitBoard, geometry } from "../sudoku/units";

/**
 * Canonical zigzag sudoku (schemas/canon/zigzag-sudoku.json): a 9x9 sudoku whose boxes
 * are nine irregular 9-cell rooms. edges.h[r][c] = 1 is a wall between (r,c) and
 * (r+1,c); edges.v[r][c] = 1 a wall between (r,c) and (r,c+1).
 */
export interface ZigzagSudokuCanon {
  hints: number[][];
  edges: { h: number[][]; v: number[][] };
}

const N = 9;

/**
 * Room id of every cell (9x9, `[row][col]`): cells joined across edges without a wall,
 * numbered in reading order of each room's first cell. A layout that isn't nine rooms of
 * nine cells still gets ids (the editors flag it; the API rejects it).
 */
export function zigzagRooms(edges: { h: number[][]; v: number[][] }): number[][] {
  const room = Array.from({ length: N }, () => Array<number>(N).fill(-1));
  let next = 0;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (room[r][c] >= 0) continue;
      room[r][c] = next;
      const stack: [number, number][] = [[r, c]];
      while (stack.length > 0) {
        const [cr, cc] = stack.pop()!;
        const open: [number, number, boolean][] = [
          [cr - 1, cc, cr > 0 && !edges.h[cr - 1]?.[cc]],
          [cr + 1, cc, cr < N - 1 && !edges.h[cr]?.[cc]],
          [cr, cc - 1, cc > 0 && !edges.v[cr]?.[cc - 1]],
          [cr, cc + 1, cc < N - 1 && !edges.v[cr]?.[cc]],
        ];
        for (const [nr, nc, passable] of open) {
          if (passable && room[nr][nc] < 0) {
            room[nr][nc] = next;
            stack.push([nr, nc]);
          }
        }
      }
      next++;
    }
  }
  return room;
}

/** Rows, columns, then the rooms as box units (so locked candidates work across rooms). */
export function zigzagGeometry(canon: Pick<ZigzagSudokuCanon, "edges">): Geometry {
  const room = zigzagRooms(canon.edges);
  const units: number[][] = [];
  for (let r = 0; r < N; r++) units.push(Array.from({ length: N }, (_, c) => r * N + c));
  for (let c = 0; c < N; c++) units.push(Array.from({ length: N }, (_, r) => r * N + c));
  const rooms: number[][] = [];
  for (let id = 0; id < N * N; id++) {
    const k = room[Math.floor(id / N)][id % N];
    (rooms[k] ??= []).push(id);
  }
  units.push(...rooms);
  return geometry(
    N * N,
    units,
    units.map((_, u) => (u < N ? "row" : u < 2 * N ? "col" : "box")),
    (id) => `${id % N},${Math.floor(id / N)}`,
    (id) => cellLabel(id, N),
    (u) => (u < N ? `row ${u + 1}` : u < 2 * N ? `column ${u - N + 1}` : `room ${u - 2 * N + 1}`)
  );
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildZigzagBoard(canon: ZigzagSudokuCanon, entered: CellValues): UnitBoard {
  const geo = zigzagGeometry(canon);
  const values = Array.from({ length: N * N }, (_, id) => {
    const r = Math.floor(id / N);
    const c = id % N;
    const hint = canon.hints[r]?.[c] ?? 0;
    const v = hint !== 0 ? hint : entered[`${c},${r}`] ?? 0;
    return v >= 1 && v <= N ? v : 0;
  });
  return UnitBoard.build(geo, values);
}
