import { Branch, ConstraintModel } from "../../types";
import { Rooms, roomsOf } from "../shading/rooms";

/** Canonical Half-Full Paint (schemas/canon/half-full-paint.json). */
export interface HalfFullPaintCanon {
  width: number;
  height: number;
  /** Room walls: h below a cell, v to its right. */
  grids: { h: number[][]; v: number[][] };
  /** On edges and corners; cell (r, c) has its centre at (2r + 1, 2c + 1). 0 white, 1 black, 2 gray. */
  circles: { dr: number; dc: number; color: number }[];
}

/** The answer shape: 1 = shaded, 0 = not. */
export interface HalfFullPaintSolution {
  states: number[][];
}

/** The board flattened to cell ids (row * width + col). */
export interface Board extends Rooms {
  width: number;
  /** The 2 or 4 cells each circle touches. */
  circles: { cells: number[]; color: number }[];
}

/** Null when a circle isn't on an edge or a corner inside the grid (the API refuses those). */
export function readBoard({ width, height, grids, circles }: HalfFullPaintCanon): Board | null {
  const spots: Board["circles"] = [];
  for (const { dr, dc, color } of circles) {
    if (dr < 1 || dc < 1 || dr >= 2 * height || dc >= 2 * width || (dr % 2 === 1 && dc % 2 === 1)) return null;
    const sides = (d: number) => (d % 2 === 1 ? [(d - 1) / 2] : [d / 2 - 1, d / 2]);
    spots.push({ cells: sides(dr).flatMap((r) => sides(dc).map((c) => r * width + c)), color });
  }
  return { width, circles: spots, ...roomsOf(height, width, grids) };
}

/** The joined groups of these cells, with no wall between. */
export function groupsOf({ near }: Rooms, cells: number[]): number[][] {
  const left = new Set(cells);
  const groups: number[][] = [];
  for (const start of cells) {
    if (!left.delete(start)) continue;
    const group = [start];
    for (const x of group) for (const y of near[x]) if (left.delete(y)) group.push(y);
    groups.push(group);
  }
  return groups;
}

/** Do the circles and rooms with every cell decided hold? Undefined is an undecided cell. */
export function fits(board: Board, shaded: (boolean | undefined)[]): boolean {
  const decided = (cells: number[]) => cells.every((x) => shaded[x] !== undefined);
  return (
    board.circles.every(({ cells, color }) => {
      if (!decided(cells)) return true;
      const more = 2 * cells.filter((x) => shaded[x]).length - cells.length;
      return color === 1 ? more > 0 : color === 0 ? more < 0 : more === 0;
    }) &&
    board.rooms.every((room) => {
      if (!decided(room)) return true;
      const on = room.filter((x) => shaded[x]);
      const off = room.filter((x) => !shaded[x]);
      if (on.length > 0 && off.length > 0 && on.length !== off.length) return false;
      return groupsOf(board, on).length <= 1 && groupsOf(board, off).length <= 1;
    })
  );
}

export function toStates({ width, near }: Board, shaded: (boolean | undefined)[]): HalfFullPaintSolution {
  const row = (r: number) => shaded.slice(r * width, (r + 1) * width).map(Number);
  return { states: Array.from({ length: near.length / width }, (_, r) => row(r)) };
}

/**
 * The rules as a plain model for the generic drivers: one cell after another. Only good for
 * small boards; the gate uses `sat.ts`.
 */
export class HalfFullPaintModel implements ConstraintModel<HalfFullPaintSolution> {
  private constructor(private readonly board: Board | null, private readonly shaded: boolean[]) {}

  static fromCanon(canon: HalfFullPaintCanon): HalfFullPaintModel {
    return new HalfFullPaintModel(readBoard(canon), []);
  }

  isDead(): boolean {
    return !this.board || !fits(this.board, this.shaded);
  }

  isSolved(): boolean {
    return !this.isDead() && this.shaded.length === this.board!.near.length;
  }

  selectBranch(): Branch | null {
    return this.shaded.length < this.board!.near.length ? { id: this.shaded.length, candidates: [0, 1] } : null;
  }

  assign(_id: number, value: number): HalfFullPaintModel {
    return new HalfFullPaintModel(this.board, [...this.shaded, value === 1]);
  }

  solution(): HalfFullPaintSolution {
    return toStates(this.board!, this.shaded);
  }
}
