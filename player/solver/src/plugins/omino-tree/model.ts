import { Branch, ConstraintModel } from "../../types";

/** Canonical Omino Tree: an arrow points from its start cell into the neighbour in `dir`. */
export interface OminoTreeCanon {
  rows: number;
  cols: number;
  /** rows x cols: the size of the cell's block, or 0. */
  numbers: number[][];
  arrows: { r: number; c: number; dir: "up" | "down" | "left" | "right" }[];
}

/** The answer shape (OminoTreeAnswer): 1 = a wall below / right of the cell. */
export interface OminoTreeSolution {
  grids: { h: number[][]; v: number[][] };
}

/** The board flattened to cell ids (row * cols + col). */
export interface Board {
  rows: number;
  cols: number;
  numbers: number[];
  near: number[][];
  /** The neighbouring cells right of and below each cell, as [cell, neighbour]. */
  borders: [number, number][];
  /** [start, end] cells. */
  arrows: [number, number][];
}

/** Null when an arrow leaves the grid (the API refuses those). */
export function readBoard({ rows, cols, numbers, arrows }: OminoTreeCanon): Board | null {
  const near: number[][] = Array.from({ length: rows * cols }, () => []);
  const borders: [number, number][] = [];
  near.forEach((_, x) => {
    if (x % cols < cols - 1) borders.push([x, x + 1]);
    if (x + cols < rows * cols) borders.push([x, x + cols]);
  });
  for (const [x, y] of borders) {
    near[x].push(y);
    near[y].push(x);
  }
  const step = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
  const pairs: [number, number][] = [];
  for (const { r, c, dir } of arrows) {
    const [r2, c2] = [r + step[dir][0], c + step[dir][1]];
    if (r < 0 || c < 0 || r >= rows || c >= cols || r2 < 0 || c2 < 0 || r2 >= rows || c2 >= cols) return null;
    pairs.push([r * cols + c, r2 * cols + c2]);
  }
  return { rows, cols, numbers: numbers.flat(), near, borders, arrows: pairs };
}

/** Is `end` the shape of `start`, in the same orientation, plus one cell? */
function grows(start: number[], end: number[], cols: number): boolean {
  if (end.length !== start.length + 1) return false;
  // Cells as (row, col) packed so that shifting a cell is adding a number.
  const pack = (x: number) => Math.floor(x / cols) * 4 * cols + (x % cols);
  const target = new Set(end.map(pack));
  const from = start.map(pack);
  return [...target].some((x) => from.every((y) => target.has(y + x - from[0])));
}

/** The pieces that joining these neighbouring cells makes: each cell's piece, as a cell list. */
export function piecesOf({ near }: Board, joined: (x: number, y: number) => boolean): number[][] {
  const piece: number[][] = [];
  near.forEach((_, start) => {
    if (piece[start]) return;
    const cells = (piece[start] = [start]);
    for (const x of cells) {
      for (const y of near[x]) {
        if (piece[y] || !joined(x, y)) continue;
        piece[y] = cells;
        cells.push(y);
      }
    }
  });
  return piece;
}

/** Do the blocks, given as each cell's cell list, solve the board? */
export function isAnswer({ numbers, arrows, cols }: Board, block: number[][]): boolean {
  if (numbers.some((n, x) => n > 0 && n !== block[x].length)) return false;
  if (arrows.some(([a, b]) => block[a] === block[b] || !grows(block[a], block[b], cols))) return false;
  const touched = new Set(arrows.flat().map((x) => block[x]));
  return block.every((cells) => touched.has(cells));
}

export function toWalls({ rows, cols, borders }: Board, block: number[][]): OminoTreeSolution {
  const h = Array.from({ length: rows - 1 }, () => new Array<number>(cols).fill(0));
  const v = Array.from({ length: rows }, () => new Array<number>(cols - 1).fill(0));
  for (const [x, y] of borders) {
    if (block[x] !== block[y]) (y === x + 1 ? v : h)[Math.floor(x / cols)][x % cols] = 1;
  }
  return { grids: { h, v } };
}

/**
 * The rules as a plain model for the generic drivers: one border after another, a wall or
 * not, checked once all are set. Only good for tiny boards; the gate uses `sat.ts`.
 */
export class OminoTreeModel implements ConstraintModel<OminoTreeSolution> {
  private constructor(private readonly board: Board | null, private readonly walls: number[]) {}

  static fromCanon(canon: OminoTreeCanon): OminoTreeModel {
    return new OminoTreeModel(readBoard(canon), []);
  }

  /** The blocks, once every border is set and no wall is inside one. */
  private blocks(): number[][] | null {
    const { board, walls } = this;
    if (!board || walls.length < board.borders.length) return null;
    const open = new Set(board.borders.flatMap(([x, y], i) => (walls[i] ? [] : [`${x},${y}`, `${y},${x}`])));
    const block = piecesOf(board, (x, y) => open.has(`${x},${y}`));
    return board.borders.every(([x, y], i) => !walls[i] || block[x] !== block[y]) ? block : null;
  }

  isDead(): boolean {
    return !this.board || (this.walls.length === this.board.borders.length && !this.isSolved());
  }

  isSolved(): boolean {
    const block = this.blocks();
    return block !== null && isAnswer(this.board!, block);
  }

  selectBranch(): Branch | null {
    return this.walls.length < this.board!.borders.length ? { id: this.walls.length, candidates: [0, 1] } : null;
  }

  assign(_id: number, value: number): OminoTreeModel {
    return new OminoTreeModel(this.board, [...this.walls, value]);
  }

  solution(): OminoTreeSolution {
    return toWalls(this.board!, this.blocks()!);
  }
}
