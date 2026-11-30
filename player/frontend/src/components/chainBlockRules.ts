import { ChainBlockCanon } from "../types/canon";

// Chain Block (type 51). Cell states: 0 unset, 1 shaded, 2 dot (marked unshaded). Clue
// cells are always shaded: `fromValues` writes them as SHADED and `toValues` leaves them
// out, so player values ("col,row" -> 1 / 2) only hold the cells the player decided.

export const UNSET = 0;
export const SHADED = 1;
export const DOT = 2;
/** A '?' clue in `cells`. */
export const QUESTION = -1;

export type Cell = [number, number];

export interface ChainBlockProblem {
  message: string;
  r: number;
  c: number;
}

const ORTHO: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG: Cell[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export function rowsOf(canon: ChainBlockCanon): number {
  return canon.cells.length;
}

export function colsOf(canon: ChainBlockCanon): number {
  return canon.cells[0]?.length ?? 0;
}

export function isClue(canon: ChainBlockCanon, r: number, c: number): boolean {
  return (canon.cells[r]?.[c] ?? 0) !== 0;
}

/** Fresh states: clue cells shaded, the rest unset. */
export function emptyStates(canon: ChainBlockCanon): number[][] {
  return canon.cells.map((row) => row.map((v) => (v !== 0 ? SHADED : UNSET)));
}

export function fromValues(canon: ChainBlockCanon, values: Record<string, number>): number[][] {
  const states = emptyStates(canon);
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

export function toValues(canon: ChainBlockCanon, states: number[][]): Record<string, number> {
  const values: Record<string, number> = {};
  states.forEach((row, r) =>
    row.forEach((s, c) => {
      if (!isClue(canon, r, c) && (s === SHADED || s === DOT)) values[`${c},${r}`] = s;
    })
  );
  return values;
}

/** Answer states: the player's grid with every clue cell written as shaded. */
export function answerStates(canon: ChainBlockCanon, states: number[][]): number[][] {
  return states.map((row, r) => row.map((s, c) => (isClue(canon, r, c) ? SHADED : s)));
}

/** The blocks: orthogonally connected groups of shaded cells (clue cells included). */
export function blocks(states: number[][]): Cell[][] {
  const seen = states.map((row) => row.map(() => false));
  const out: Cell[][] = [];
  for (let r = 0; r < states.length; r++) {
    for (let c = 0; c < states[r].length; c++) {
      if (states[r][c] !== SHADED || seen[r][c]) continue;
      seen[r][c] = true;
      const block: Cell[] = [];
      const stack: Cell[] = [[r, c]];
      while (stack.length > 0) {
        const [cr, cc] = stack.pop()!;
        block.push([cr, cc]);
        for (const [dr, dc] of ORTHO) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (states[nr]?.[nc] === SHADED && !seen[nr][nc]) {
            seen[nr][nc] = true;
            stack.push([nr, nc]);
          }
        }
      }
      out.push(block);
    }
  }
  return out;
}

/** A key equal for two blocks exactly when they have the same size and shape, rotations and reflections included. */
export function shapeKey(cells: Cell[]): string {
  let best: string | null = null;
  for (let t = 0; t < 8; t++) {
    const pts = cells.map(([r0, c0]) => {
      let r = r0;
      let c = c0;
      if (t & 1) [r, c] = [c, r];
      if (t & 2) r = -r;
      if (t & 4) c = -c;
      return [r, c] as Cell;
    });
    const mr = Math.min(...pts.map(([r]) => r));
    const mc = Math.min(...pts.map(([, c]) => c));
    const key = pts
      .map(([r, c]) => [r - mr, c - mc] as Cell)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
      .map(([r, c]) => `${r},${c}`)
      .join(";");
    if (best === null || key < best) best = key;
  }
  return best ?? "";
}

/** For each block, the indices of the blocks it touches at a corner. */
export function cornerNeighbours(bs: Cell[][]): Set<number>[] {
  const owner = new Map<string, number>();
  bs.forEach((b, i) => b.forEach(([r, c]) => owner.set(`${r},${c}`, i)));
  return bs.map((b, i) => {
    const out = new Set<number>();
    for (const [r, c] of b) {
      for (const [dr, dc] of DIAG) {
        const j = owner.get(`${r + dr},${c + dc}`);
        if (j !== undefined && j !== i) out.add(j);
      }
    }
    return out;
  });
}

/** Each block's chain id: blocks linked through corners, transitively, share one. */
export function chainIds(bs: Cell[][]): number[] {
  const adj = cornerNeighbours(bs);
  const id = bs.map(() => -1);
  for (let s = 0; s < bs.length; s++) {
    if (id[s] >= 0) continue;
    id[s] = s;
    const stack = [s];
    while (stack.length > 0) {
      const x = stack.pop()!;
      for (const y of adj[x]) {
        if (id[y] < 0) {
          id[y] = s;
          stack.push(y);
        }
      }
    }
  }
  return id;
}

/** The clue cells in a block. */
function cluesIn(canon: ChainBlockCanon, block: Cell[]): number[] {
  return block.map(([r, c]) => canon.cells[r]?.[c] ?? 0).filter((v) => v !== 0);
}

/** Pairs of block indices in one chain with the same size and shape (among `only`, if given). */
export function chainTwins(bs: Cell[][], only?: (i: number) => boolean): [number, number][] {
  const ids = chainIds(bs);
  const keys = bs.map(shapeKey);
  const out: [number, number][] = [];
  for (let i = 0; i < bs.length; i++) {
    if (only && !only(i)) continue;
    for (let j = i + 1; j < bs.length; j++) {
      if (only && !only(j)) continue;
      if (ids[i] === ids[j] && keys[i] === keys[j]) out.push([i, j]);
    }
  }
  return out;
}

/** The five rules (clue cells count as shaded whatever `states` says). */
export function validateChainBlock(canon: ChainBlockCanon, states: number[][]): boolean {
  const bs = blocks(answerStates(canon, states));
  if (bs.length === 0) return false;
  for (const b of bs) {
    const clues = cluesIn(canon, b);
    if (clues.length !== 1) return false;
    if (clues[0] > 0 && b.length !== clues[0]) return false;
  }
  if (cornerNeighbours(bs).some((n) => n.size === 0)) return false;
  return chainTwins(bs).length === 0;
}

/** Cells of blocks the decided cells (shaded, or dotted = unshaded) already break (Errors: On). */
export function brokenCells(canon: ChainBlockCanon, states: number[][]): Set<string> {
  const s = answerStates(canon, states);
  const rows = s.length;
  const cols = s[0]?.length ?? 0;
  const inside = (r: number, c: number) => r >= 0 && r < rows && c >= 0 && c < cols;
  const bs = blocks(s);
  const out = new Set<string>();
  const mark = (b: Cell[]) => b.forEach(([r, c]) => out.add(`${r},${c}`));
  // Closed: no unset orthogonal neighbour, so the block can't grow any more.
  const closed = bs.map((b) => b.every(([r, c]) => ORTHO.every(([dr, dc]) => !inside(r + dr, c + dc) || s[r + dr][c + dc] !== UNSET)));
  bs.forEach((b, i) => {
    const clues = cluesIn(canon, b);
    const n = clues.length === 1 ? clues[0] : 0;
    const key = new Set(b.map(([r, c]) => `${r},${c}`));
    const lonely =
      closed[i] &&
      b.every(([r, c]) =>
        DIAG.every(([dr, dc]) => {
          const nr = r + dr;
          const nc = c + dc;
          return !inside(nr, nc) || key.has(`${nr},${nc}`) || s[nr][nc] === DOT;
        })
      );
    if (
      clues.length > 1 ||
      (n > 0 && b.length > n) ||
      (closed[i] && (clues.length === 0 || (n > 0 && b.length < n))) ||
      lonely
    ) {
      mark(b);
    }
  });
  for (const [i, j] of chainTwins(bs, (k) => closed[k])) {
    mark(bs[i]);
    mark(bs[j]);
  }
  return out;
}

/** Non-clue cells shaded or dotted, over all non-clue cells, 0-100. */
export function chainBlockProgress(canon: ChainBlockCanon, states: number[][]): number {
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
export function chainBlockFormatProblems(canon: ChainBlockCanon): ChainBlockProblem[] {
  const problems: ChainBlockProblem[] = [];
  const cols = colsOf(canon);
  canon.cells.forEach((row, r) => {
    if (row.length !== cols) problems.push({ message: `Row ${r + 1} has ${row.length} cells, not ${cols}`, r, c: 0 });
    row.forEach((v, c) => {
      if (!Number.isInteger(v) || v < QUESTION) problems.push({ message: `R${r + 1}C${c + 1}: ${v} is not a clue`, r, c });
    });
  });
  return problems;
}

/** Misread warnings: suspicious but saveable once overridden. */
export function chainBlockWarnings(canon: ChainBlockCanon): ChainBlockProblem[] {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const out: ChainBlockProblem[] = [];
  let count = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = canon.cells[r][c];
      if (v === 0) continue;
      count++;
      if (v > rows * cols) out.push({ message: `R${r + 1}C${c + 1}: ${v} is bigger than the board`, r, c });
      if (isClue(canon, r, c + 1)) out.push({ message: `R${r + 1}C${c + 1} and R${r + 1}C${c + 2} are clues side by side`, r, c });
      if (isClue(canon, r + 1, c)) out.push({ message: `R${r + 1}C${c + 1} and R${r + 2}C${c + 1} are clues side by side`, r, c });
    }
  }
  if (count === 0) out.unshift({ message: "No clues", r: 0, c: 0 });
  return out;
}
