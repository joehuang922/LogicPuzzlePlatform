/**
 * Zigzag sudoku (type 52): a 9x9 sudoku whose boxes are nine irregular 9-cell rooms
 * outlined by walls. Room ids come from the solver's `zigzagRooms`; this file adds the
 * editor's format problems (mirrored by the API's semanticChecks[52] and Android's
 * ZigzagSudokuAuthoring.formatProblems) and the givens' misread warning.
 */
import { zigzagRooms } from "@puzzle/solver";
import { ZigzagSudokuCanon } from "../types/canon";
import { conflictCells } from "./sudokuRules";

export const ZIGZAG_SIZE = 9;

export { zigzagRooms };

export interface ZigzagFormatProblem {
  message: string;
  /** Cells to mark, as "col,row" keys. */
  cells: string[];
}

/** The sudoku-rules dims of a zigzag board: 9x9 with the canon's rooms. */
export function zigzagDims(edges: ZigzagSudokuCanon["edges"]) {
  return { roomWidth: 3, roomHeight: 3, size: ZIGZAG_SIZE, rooms: zigzagRooms(edges) };
}

/**
 * Layout problems that block saving: a wall with the same room on both sides (it doesn't
 * close anything off), and rooms that aren't nine rooms of nine cells. The board may hold
 * these mid-edit; they're listed and marked, never refused or fixed.
 */
export function zigzagSudokuFormatProblems(canon: ZigzagSudokuCanon): ZigzagFormatProblem[] {
  const n = ZIGZAG_SIZE;
  const { h, v } = canon.edges;
  const problems: ZigzagFormatProblem[] = [];
  const room = zigzagRooms(canon.edges);
  const dangling: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (r < n - 1 && h[r]?.[c] === 1 && room[r][c] === room[r + 1][c]) dangling.push(`${c},${r}`, `${c},${r + 1}`);
      if (c < n - 1 && v[r]?.[c] === 1 && room[r][c] === room[r][c + 1]) dangling.push(`${c},${r}`, `${c + 1},${r}`);
    }
  }
  if (dangling.length > 0) {
    problems.push({ message: "A wall doesn't close off a room (same room on both sides)", cells: [...new Set(dangling)] });
  }
  const members = new Map<number, string[]>();
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cells = members.get(room[r][c]) ?? [];
      cells.push(`${c},${r}`);
      members.set(room[r][c], cells);
    }
  }
  const wrong = [...members.values()].filter((cells) => cells.length !== n);
  if (members.size !== n || wrong.length > 0) {
    const sizes = [...members.values()].map((cells) => cells.length).join(", ");
    problems.push({
      message: `The walls must make 9 rooms of 9 cells (now ${members.size} rooms: ${sizes})`,
      cells: wrong.flat(),
    });
  }
  return problems;
}

/** Givens that repeat a digit in a row, column or room: likely misreads (a warning). */
export function zigzagRepeatedGivens(canon: ZigzagSudokuCanon): Set<string> {
  return conflictCells(zigzagDims(canon.edges), canon.hints);
}

/** Size of the room holding each cell, `[row][col]` (shown on cells of a wrong-size room). */
export function zigzagRoomSizes(room: number[][]): number[][] {
  const count = new Map<number, number>();
  for (const id of room.flat()) count.set(id, (count.get(id) ?? 0) + 1);
  return room.map((line) => line.map((id) => count.get(id) ?? 0));
}
