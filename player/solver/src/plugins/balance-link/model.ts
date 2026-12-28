import { Branch, ConstraintModel } from "../../types";

/** Canonical Balance Link: 0 white, 1 black, 10 and up a symbol. */
export interface BalanceLinkCanon {
  cells: number[][];
}

/** The answer shape (BalanceLinkAnswer): 1 = a segment between neighbouring cells. */
export interface BalanceLinkSolution {
  edges: { h: number[][]; v: number[][] };
}

const BLACK = 1;
const isSymbol = (v: number) => v >= 10;

/** Two identical symbols that a balanced line could join. */
export interface Pair {
  ends: [number, number];
  /** Each cell the line could use, the ends included -> its mirror image. */
  mirror: Map<number, number>;
}

/** The board flattened to cell ids (row * cols + col). */
export interface Board {
  rows: number;
  cols: number;
  /** Cell -> its orthogonal neighbours that aren't black; none for a black cell. */
  near: number[][];
  symbols: number[];
  pairs: Pair[];
}

export function readBoard({ cells }: BalanceLinkCanon): Board {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const code = cells.flat();
  const near = code.map((v, x) => {
    if (v === BLACK) return [];
    const c = x % cols;
    const all = [x - cols, x + cols, c > 0 ? x - 1 : -1, c < cols - 1 ? x + 1 : -1];
    return all.filter((y) => y >= 0 && y < code.length && code[y] !== BLACK);
  });
  const symbols = code.flatMap((v, x) => (isSymbol(v) ? [x] : []));
  const pairs: Pair[] = [];
  for (const a of symbols) {
    for (const b of symbols) {
      if (a >= b || code[a] !== code[b]) continue;
      const reflect = mirrorOf(a, b, rows, cols);
      if (!reflect) continue;
      // Cells a line from a can get to while its mirror image stays clear as well.
      const open = (x: number) => x === a || x === b || code[x] === 0;
      const mirror = new Map([[a, b]]);
      for (const x of mirror.keys()) {
        for (const y of near[x]) {
          const image = reflect(y);
          if (!mirror.has(y) && open(y) && image >= 0 && open(image)) mirror.set(y, image);
        }
      }
      if (mirror.has(b)) pairs.push({ ends: [a, b], mirror });
    }
  }
  return { rows, cols, near, symbols, pairs };
}

/**
 * The mirror that swaps cells a and b, as a map on cell ids (-1: off the board). Null when
 * they share no row, column or 45 degree diagonal: no other mirror keeps to the grid.
 */
function mirrorOf(a: number, b: number, rows: number, cols: number): ((x: number) => number) | null {
  const [ar, ac, br, bc] = [Math.floor(a / cols), a % cols, Math.floor(b / cols), b % cols];
  const map = (to: (r: number, c: number) => [number, number]) => (x: number) => {
    const [r, c] = to(Math.floor(x / cols), x % cols);
    return r < 0 || c < 0 || r >= rows || c >= cols ? -1 : r * cols + c;
  };
  if (ar === br) return map((r, c) => [r, ac + bc - c]);
  if (ac === bc) return map((r, c) => [ar + br - r, c]);
  if (br - ar === bc - ac) return map((r, c) => [ar + bc - c, ar + bc - r]);
  if (br - ar === ac - bc) return map((r, c) => [c + ar - bc, r - ar + bc]);
  return null;
}

/** The answer drawn by these lines, each a list of cells from end to end. */
export function toEdges({ rows, cols }: Board, lines: number[][]): BalanceLinkSolution {
  const h = Array.from({ length: rows }, () => new Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => new Array<number>(cols).fill(0));
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const x = Math.min(line[i - 1], line[i]);
      const across = Math.abs(line[i] - line[i - 1]) === 1 && Math.floor(line[i] / cols) === Math.floor(line[i - 1] / cols);
      (across ? h : v)[Math.floor(x / cols)][x % cols] = 1;
    }
  }
  return { edges: { h, v } };
}

/** Does the line read the same from its other end once reflected? */
export function isBalanced(line: number[], { mirror }: Pair): boolean {
  return line.every((x, i) => mirror.get(x) === line[line.length - 1 - i]);
}

/**
 * The rules as a plain model for the generic drivers: take the first symbol without a line
 * and try every balanced line from it. Listing those is only practical on small boards; the
 * gate uses `sat.ts`.
 */
export class BalanceLinkModel implements ConstraintModel<BalanceLinkSolution> {
  private readonly open: number | undefined;
  private readonly options: number[][];

  private constructor(private readonly board: Board, private readonly lines: number[][]) {
    const used = new Set(lines.flat());
    this.open = board.symbols.find((x) => !used.has(x));
    this.options = [];
    if (this.open === undefined) return;
    for (const pair of board.pairs) {
      if (pair.ends[0] !== this.open || used.has(pair.ends[1])) continue;
      const line = [this.open];
      const extend = (x: number) => {
        if (x === pair.ends[1]) {
          if (isBalanced(line, pair)) this.options.push([...line]);
          return;
        }
        for (const y of board.near[x]) {
          if (used.has(y) || line.includes(y) || !pair.mirror.has(y)) continue;
          line.push(y);
          extend(y);
          line.pop();
        }
      };
      extend(this.open);
    }
  }

  static fromCanon(canon: BalanceLinkCanon): BalanceLinkModel {
    return new BalanceLinkModel(readBoard(canon), []);
  }

  isDead(): boolean {
    return this.board.symbols.length === 0 || (this.open !== undefined && this.options.length === 0);
  }

  isSolved(): boolean {
    return this.board.symbols.length > 0 && this.open === undefined;
  }

  selectBranch(): Branch | null {
    return this.open === undefined ? null : { id: this.open, candidates: this.options.map((_, i) => i) };
  }

  assign(_id: number, value: number): BalanceLinkModel {
    return new BalanceLinkModel(this.board, [...this.lines, this.options[value]]);
  }

  solution(): BalanceLinkSolution {
    return toEdges(this.board, this.lines);
  }
}
