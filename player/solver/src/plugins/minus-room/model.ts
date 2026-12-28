import { Branch, ConstraintModel } from "../../types";
import { Rooms, roomsOf } from "../shading/rooms";

/** Canonical Minus Room (schemas/canon/minus-room.json). */
export interface MinusRoomCanon {
  rows: number;
  cols: number;
  /** Cells take 1..max. */
  max: number;
  /** rows x cols: a given number, or 0. */
  cells: number[][];
  /** Room walls: h below a cell, v to its right. */
  edges: { h: number[][]; v: number[][] };
  /** Differences on edges; cell (r, c) is (2r, 2c), so an edge has one odd coordinate. */
  circles: { dr: number; dc: number; value: number }[];
}

/** The board flattened to cell ids (row * cols + col). */
export interface Board extends Rooms {
  cols: number;
  max: number;
  givens: number[];
  circles: { a: number; b: number; value: number }[];
  /** The 2x2 squares. */
  squares: number[][];
}

/** Null when a circle isn't on an edge between two cells (the API refuses those). */
export function readBoard({ rows, cols, max, cells, edges, circles }: MinusRoomCanon): Board | null {
  const givens = cells.flat();
  const { rooms, near } = roomsOf(rows, cols, edges);
  const squares = givens.flatMap((_, x) =>
    x % cols < cols - 1 && x + cols < givens.length ? [[x, x + 1, x + cols, x + cols + 1]] : [],
  );
  const pairs: Board["circles"] = [];
  for (const { dr, dc, value } of circles) {
    if ((dr + dc) % 2 !== 1 || dr < 0 || dc < 0 || dr > 2 * (rows - 1) || dc > 2 * (cols - 1)) return null;
    const a = Math.floor(dr / 2) * cols + Math.floor(dc / 2);
    pairs.push({ a, b: Math.ceil(dr / 2) * cols + Math.ceil(dc / 2), value });
  }
  return { cols, max, givens, rooms, near, circles: pairs, squares };
}

/** Do these numbers break no rule yet? 0 is a cell still to fill; with none left, they solve the board. */
export function fits({ max, givens, rooms, near, circles, squares }: Board, numbers: number[]): boolean {
  if (numbers.some((n, x) => n > max || (n > 0 && givens[x] > 0 && n !== givens[x]))) return false;
  const seen = new Set<number>();
  for (const room of rooms) {
    const complete = new Set<number>();
    for (const start of room) {
      const n = numbers[start];
      if (n === 0 || seen.has(start)) continue;
      seen.add(start);
      const block = [start];
      let open = false;
      for (const x of block) {
        for (const y of near[x]) {
          if (numbers[y] === 0) open = true;
          if (numbers[y] !== n || seen.has(y)) continue;
          seen.add(y);
          block.push(y);
        }
      }
      if (block.length > n || (block.length < n && !open)) return false;
      if (block.length < n) continue;
      if (complete.has(n)) return false;
      complete.add(n);
    }
  }
  return (
    circles.every(({ a, b, value }) => !numbers[a] || !numbers[b] || Math.abs(numbers[a] - numbers[b]) === value) &&
    squares.every(([x, ...rest]) => numbers[x] === 0 || rest.some((y) => numbers[y] !== numbers[x]))
  );
}

export function toGrid({ cols }: Board, numbers: number[]): number[][] {
  return Array.from({ length: numbers.length / cols }, (_, r) => numbers.slice(r * cols, (r + 1) * cols));
}

/**
 * The rules as a plain model for the generic drivers: one cell after another. Only good for
 * small boards; the gate uses `sat.ts`.
 */
export class MinusRoomModel implements ConstraintModel {
  private constructor(private readonly board: Board | null, private readonly numbers: number[]) {}

  static fromCanon(canon: MinusRoomCanon): MinusRoomModel {
    return new MinusRoomModel(readBoard(canon), canon.cells.flat());
  }

  isDead(): boolean {
    return !this.board || !fits(this.board, this.numbers);
  }

  isSolved(): boolean {
    return !this.isDead() && !this.numbers.includes(0);
  }

  selectBranch(): Branch | null {
    const id = this.numbers.indexOf(0);
    return id < 0 ? null : { id, candidates: Array.from({ length: this.board!.max }, (_, i) => i + 1) };
  }

  assign(id: number, value: number): MinusRoomModel {
    return new MinusRoomModel(this.board, this.numbers.map((n, x) => (x === id ? value : n)));
  }

  solution(): number[][] {
    return toGrid(this.board!, this.numbers);
  }
}
