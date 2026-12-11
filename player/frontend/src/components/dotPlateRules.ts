import { DotPlateCanon } from "../types/canon";

// Dot Plate (type 59). Lines along the grid divide the board into blocks: none a
// rectangle, none holding a 2x2 square, no line dead-ending inside a block, and exactly 3
// lines (the border included) at every dot.
//
// Edge grids: h (rows-1) x cols is the edge below cell (r, c); v rows x (cols-1) the edge
// right of it. Player edge states: 0 = empty, 1 = line, 2 = cross (no line). Player values
// are "h:r,c" / "v:r,c" -> 1 | 2; empty and given edges are omitted.

export const EMPTY = 0;
export const LINE = 1;
export const CROSS = 2;

export interface Edges {
  h: number[][];
  v: number[][];
}

export interface DotPlateProblem {
  message: string;
  /** The grid point the problem is about, if any. */
  point?: [number, number];
}

export function dims(canon: DotPlateCanon): { rows: number; cols: number } {
  return { rows: canon.dots.length - 1, cols: (canon.dots[0]?.length ?? 1) - 1 };
}

export function emptyEdges(rows: number, cols: number): Edges {
  return {
    h: Array.from({ length: Math.max(rows - 1, 0) }, () => Array<number>(cols).fill(0)),
    v: Array.from({ length: rows }, () => Array<number>(Math.max(cols - 1, 0)).fill(0)),
  };
}

export function isGiven(canon: DotPlateCanon, kind: "h" | "v", r: number, c: number): boolean {
  return canon.grids[kind][r]?.[c] === 1;
}

/** Edge states from player values, given lines forced to lines. */
export function fromValues(canon: DotPlateCanon, values: Record<string, number>): Edges {
  const { rows, cols } = dims(canon);
  const edges = emptyEdges(rows, cols);
  for (const [key, val] of Object.entries(values)) {
    const kind = key[0];
    if ((kind !== "h" && kind !== "v") || key[1] !== ":" || (val !== LINE && val !== CROSS)) continue;
    const [r, c] = key.slice(2).split(",").map(Number);
    const row = edges[kind][r];
    if (!row || !Number.isInteger(c) || c < 0 || c >= row.length) continue;
    row[c] = val;
  }
  for (const kind of ["h", "v"] as const) {
    edges[kind].forEach((row, r) => row.forEach((_, c) => isGiven(canon, kind, r, c) && (row[c] = LINE)));
  }
  return edges;
}

export function toValues(canon: DotPlateCanon, edges: Edges): Record<string, number> {
  const values: Record<string, number> = {};
  for (const kind of ["h", "v"] as const) {
    edges[kind].forEach((row, r) =>
      row.forEach((s, c) => {
        if (s !== EMPTY && !isGiven(canon, kind, r, c)) values[`${kind}:${r},${c}`] = s;
      })
    );
  }
  return values;
}

/** The answer: every interior edge's state, given lines as lines. */
export function toAnswer(canon: DotPlateCanon, values: Record<string, number>): { grids: Edges } {
  return { grids: fromValues(canon, values) };
}

/** Player values from a saved answer. */
export function answerToValues(canon: DotPlateCanon, answer: { grids?: Edges } | null | undefined): Record<string, number> {
  const grids = answer?.grids;
  if (!grids || !Array.isArray(grids.h) || !Array.isArray(grids.v)) return {};
  const values: Record<string, number> = {};
  for (const kind of ["h", "v"] as const) {
    grids[kind].forEach((row, r) =>
      (row ?? []).forEach((s, c) => {
        if ((s === LINE || s === CROSS) && !isGiven(canon, kind, r, c)) values[`${kind}:${r},${c}`] = s;
      })
    );
  }
  return values;
}

/** The edge to each side of grid point (r, c): its state, or "border", or null off the board. */
function pointEdges(edges: Edges, rows: number, cols: number, r: number, c: number): (number | "border")[] {
  const out: (number | "border")[] = [];
  const onRow = r === 0 || r === rows;
  const onCol = c === 0 || c === cols;
  // left, right: along row r
  if (c > 0) out.push(onRow ? "border" : edges.h[r - 1][c - 1]);
  if (c < cols) out.push(onRow ? "border" : edges.h[r - 1][c]);
  // up, down: along column c
  if (r > 0) out.push(onCol ? "border" : edges.v[r - 1][c - 1]);
  if (r < rows) out.push(onCol ? "border" : edges.v[r][c - 1]);
  return out;
}

/** Lines at grid point (r, c), the border included, and how many of its edges are still empty. */
export function pointCounts(edges: Edges, rows: number, cols: number, r: number, c: number): { lines: number; open: number } {
  let lines = 0;
  let open = 0;
  for (const e of pointEdges(edges, rows, cols, r, c)) {
    if (e === "border" || e === LINE) lines++;
    else if (e === EMPTY) open++;
  }
  return { lines, open };
}

/** Block id of each cell: cells joined across edges that aren't lines. */
export function computeBlocks(rows: number, cols: number, edges: Edges): { id: number[][]; count: number } {
  const id = Array.from({ length: rows }, () => Array<number>(cols).fill(-1));
  let count = 0;
  for (let r0 = 0; r0 < rows; r0++) {
    for (let c0 = 0; c0 < cols; c0++) {
      if (id[r0][c0] >= 0) continue;
      id[r0][c0] = count;
      const stack: [number, number][] = [[r0, c0]];
      while (stack.length) {
        const [r, c] = stack.pop()!;
        const next: [number, number, boolean][] = [
          [r + 1, c, r + 1 < rows && edges.h[r][c] !== LINE],
          [r - 1, c, r > 0 && edges.h[r - 1][c] !== LINE],
          [r, c + 1, c + 1 < cols && edges.v[r][c] !== LINE],
          [r, c - 1, c > 0 && edges.v[r][c - 1] !== LINE],
        ];
        for (const [nr, nc, open] of next) {
          if (open && id[nr][nc] < 0) {
            id[nr][nc] = count;
            stack.push([nr, nc]);
          }
        }
      }
      count++;
    }
  }
  return { id, count };
}

interface BlockInfo {
  cells: [number, number][];
  rectangle: boolean;
  square2x2: boolean;
  /** A line inside it: the same block on both sides. */
  innerLine: boolean;
  /** Every non-line edge between two of its cells is crossed: it can't be split further. */
  final: boolean;
}

function blockInfo(rows: number, cols: number, edges: Edges): { id: number[][]; blocks: BlockInfo[] } {
  const { id, count } = computeBlocks(rows, cols, edges);
  const blocks: BlockInfo[] = Array.from({ length: count }, () => ({
    cells: [],
    rectangle: false,
    square2x2: false,
    innerLine: false,
    final: true,
  }));
  const box = Array.from({ length: count }, () => [Infinity, Infinity, -Infinity, -Infinity]);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = id[r][c];
      blocks[k].cells.push([r, c]);
      const b = box[k];
      b[0] = Math.min(b[0], r);
      b[1] = Math.min(b[1], c);
      b[2] = Math.max(b[2], r);
      b[3] = Math.max(b[3], c);
    }
  }
  blocks.forEach((b, k) => {
    const [r0, c0, r1, c1] = box[k];
    b.rectangle = b.cells.length === (r1 - r0 + 1) * (c1 - c0 + 1);
  });
  const inner = (s: number, a: number, b: number) => {
    if (a !== b) return;
    if (s === LINE) blocks[a].innerLine = true;
    else if (s === EMPTY) blocks[a].final = false;
  };
  for (let r = 0; r + 1 < rows; r++) for (let c = 0; c < cols; c++) inner(edges.h[r][c], id[r][c], id[r + 1][c]);
  for (let r = 0; r < rows; r++) for (let c = 0; c + 1 < cols; c++) inner(edges.v[r][c], id[r][c], id[r][c + 1]);
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const k = id[r][c];
      if (id[r + 1][c] === k && id[r][c + 1] === k && id[r + 1][c + 1] === k) blocks[k].square2x2 = true;
    }
  }
  return { id, blocks };
}

const blockValid = (b: BlockInfo) => !b.rectangle && !b.square2x2 && !b.innerLine;

/** True when [edges] solve the puzzle. */
export function validateDotPlate(canon: DotPlateCanon, edges: Edges): boolean {
  const { rows, cols } = dims(canon);
  for (const kind of ["h", "v"] as const) {
    for (let r = 0; r < canon.grids[kind].length; r++) {
      for (let c = 0; c < canon.grids[kind][r].length; c++) {
        if (canon.grids[kind][r][c] === 1 && edges[kind][r][c] !== LINE) return false;
      }
    }
  }
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      if (canon.dots[r][c] === 1 && pointCounts(edges, rows, cols, r, c).lines !== 3) return false;
    }
  }
  return blockInfo(rows, cols, edges).blocks.every(blockValid);
}

/** Percent of cells in valid blocks (not a rectangle, no 2x2, no line inside). */
export function dotPlateProgress(canon: DotPlateCanon, edges: Edges): number {
  const { rows, cols } = dims(canon);
  if (rows <= 0 || cols <= 0) return 0;
  const { blocks } = blockInfo(rows, cols, edges);
  const good = blocks.filter(blockValid).reduce((n, b) => n + b.cells.length, 0);
  return Math.round((good / (rows * cols)) * 100);
}

export interface DotPlateErrors {
  /** Grid points "r,c" of dots that can't end with 3 lines. */
  dots: Set<string>;
  /** Cells "r,c" in a block or 2x2 square that can't become valid. */
  cells: Set<string>;
  /** Line edges "h:r,c" / "v:r,c" that dead-end against crosses. */
  lines: Set<string>;
}

/** What Errors On marks: only mistakes more lines or crosses can't fix. */
export function dotPlateErrors(canon: DotPlateCanon, edges: Edges): DotPlateErrors {
  const { rows, cols } = dims(canon);
  const errors: DotPlateErrors = { dots: new Set(), cells: new Set(), lines: new Set() };
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const { lines, open } = pointCounts(edges, rows, cols, r, c);
      if (canon.dots[r][c] === 1 && (lines > 3 || lines + open < 3)) errors.dots.add(`${r},${c}`);
      const inside = r > 0 && r < rows && c > 0 && c < cols;
      if (inside && lines === 1 && open === 0) {
        const around: [string, number][] = [
          [`h:${r - 1},${c - 1}`, edges.h[r - 1][c - 1]],
          [`h:${r - 1},${c}`, edges.h[r - 1][c]],
          [`v:${r - 1},${c - 1}`, edges.v[r - 1][c - 1]],
          [`v:${r},${c - 1}`, edges.v[r][c - 1]],
        ];
        for (const [key, s] of around) if (s === LINE) errors.lines.add(key);
      }
    }
  }
  const { blocks } = blockInfo(rows, cols, edges);
  for (const b of blocks) {
    if (b.final && (b.rectangle || b.square2x2)) b.cells.forEach(([r, c]) => errors.cells.add(`${r},${c}`));
  }
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      if (edges.h[r][c] === CROSS && edges.h[r][c + 1] === CROSS && edges.v[r][c] === CROSS && edges.v[r + 1][c] === CROSS) {
        for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]]) errors.cells.add(`${r + dr},${c + dc}`);
      }
    }
  }
  return errors;
}

/**
 * Format problems: a hard block on saving, also rejected by the API (checkDotPlate in
 * api/src/lib/schema.ts). The dot grid is rectangular and at least 3x3 points, the given
 * lines fit it, no dot sits on a corner, no dot has more than 3 lines.
 */
export function dotPlateFormatProblems(canon: DotPlateCanon): DotPlateProblem[] {
  const problems: DotPlateProblem[] = [];
  const { rows, cols } = dims(canon);
  if (canon.dots.some((row) => row.length !== cols + 1)) return [{ message: "The dot grid isn't rectangular" }];
  if (rows < 2 || cols < 2) return [{ message: "The board must be at least 2x2 cells" }];
  const { h, v } = canon.grids;
  if (h.length !== rows - 1 || h.some((row) => row.length !== cols) || v.length !== rows || v.some((row) => row.length !== cols - 1)) {
    return [{ message: `The given lines don't fit a ${rows}x${cols} board` }];
  }
  const given: Edges = { h, v };
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      if (canon.dots[r][c] !== 1) continue;
      const where = `point R${r}C${c}`;
      if ((r === 0 || r === rows) && (c === 0 || c === cols)) {
        problems.push({ message: `A dot on the corner ${where}: it can only have 2 lines`, point: [r, c] });
      } else if (pointCounts(given, rows, cols, r, c).lines > 3) {
        problems.push({ message: `The dot at ${where} has more than 3 lines`, point: [r, c] });
      }
    }
  }
  return problems;
}

/** Overridable misread warnings. */
export function dotPlateWarnings(canon: DotPlateCanon): DotPlateProblem[] {
  return canon.dots.some((row) => row.includes(1)) ? [] : [{ message: "No dots" }];
}

export function createEmptyDotPlate(rows: number, cols: number): DotPlateCanon {
  return {
    dots: Array.from({ length: rows + 1 }, () => Array<number>(cols + 1).fill(0)),
    grids: emptyEdges(rows, cols),
  };
}
