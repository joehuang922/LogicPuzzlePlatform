import { DotchiLoopCanon } from "../types/canon";
import {
  CountryRoadProblem,
  Loop,
  brokenSegments,
  computeRooms,
  countryRoadFormatProblems,
  degrees,
  dims,
  isSingleLoop,
} from "./countryRoadRules";

// The walls, the loop, the marks and their player values ("h:r,c", "v:r,c", "m:r,c") are
// Country Road's.
export { CROSS, DOT, dims, fromValues, toValues } from "./countryRoadRules";
export type { Loop } from "./countryRoadRules";

// What a cell holds.
export const WHITE = 1; // on the loop
export const BLACK = 2; // off the loop

type Cell = [number, number];

function cellsWith(canon: DotchiLoopCanon, value: number): Cell[] {
  return canon.cells.flatMap((row, r) => row.flatMap((x, c): Cell[] => (x === value ? [[r, c]] : [])));
}

/** The white circles the loop passes through (two segments), by room, and how it passes each. */
function passed(canon: DotchiLoopCanon, loop: Loop): { cells: Cell[]; straight: boolean[] }[] {
  const { rows, cols } = dims(canon);
  const { ids, count } = computeRooms(canon);
  const deg = degrees(rows, cols, loop);
  const rooms = Array.from({ length: count }, () => ({ cells: [] as Cell[], straight: [] as boolean[] }));
  for (const [r, c] of cellsWith(canon, WHITE)) {
    if (deg[r][c] !== 2) continue;
    const across = (loop.h[r][c - 1] ?? 0) + (loop.h[r][c] ?? 0);
    rooms[ids[r][c]].cells.push([r, c]);
    rooms[ids[r][c]].straight.push(across !== 1);
  }
  return rooms;
}

const mixed = (straight: boolean[]) => straight.includes(true) && straight.includes(false);

/** One loop through every white circle and no black one, all straight or all turning in a room. */
export function validateDotchiLoop(canon: DotchiLoopCanon, loop: Loop): boolean {
  const { rows, cols } = dims(canon);
  if (!isSingleLoop(rows, cols, loop)) return false;
  const deg = degrees(rows, cols, loop);
  return (
    cellsWith(canon, WHITE).every(([r, c]) => deg[r][c] === 2) &&
    cellsWith(canon, BLACK).every(([r, c]) => deg[r][c] === 0) &&
    !passed(canon, loop).some(({ straight }) => mixed(straight))
  );
}

/** White circles the loop passes through, over all of them, 0-100. */
export function dotchiLoopProgress(canon: DotchiLoopCanon, loop: Loop): number {
  const whites = cellsWith(canon, WHITE).length;
  if (whites === 0) return 0;
  return (passed(canon, loop).reduce((n, { cells }) => n + cells.length, 0) / whites) * 100;
}

export interface Broken {
  circles: Set<string>; // "r,c"
  segments: Set<string>; // "h:r,c" / "v:r,c"
}

/**
 * What the drawing already breaks: the white circles passed in a room where the loop goes
 * straight on one and turns on another, black circles on the loop, branches, and a closed
 * loop that leaves out a white circle or another segment.
 */
export function brokenClues(canon: DotchiLoopCanon, loop: Loop): Broken {
  const { rows, cols } = dims(canon);
  const deg = degrees(rows, cols, loop);
  const circles = [
    ...passed(canon, loop).flatMap(({ cells, straight }) => (mixed(straight) ? cells : [])),
    ...cellsWith(canon, BLACK).filter(([r, c]) => deg[r][c] > 0),
  ];
  const whites = cellsWith(canon, WHITE).map((cell) => cell.join(","));
  return {
    circles: new Set(circles.map((cell) => cell.join(","))),
    segments: brokenSegments(rows, cols, loop, (cells) => whites.every((cell) => cells.has(cell))),
  };
}

/** What the API rejects too (semanticChecks[77]): Country Road's checks of the walls. */
export function dotchiLoopFormatProblems(canon: DotchiLoopCanon): CountryRoadProblem[] {
  return countryRoadFormatProblems({ ...canon, cells: canon.cells.map((row) => row.map(() => 0)) });
}

/** Misread warnings: suspicious but saveable once overridden. */
export function dotchiLoopWarnings(canon: DotchiLoopCanon): CountryRoadProblem[] {
  const warnings: CountryRoadProblem[] = [];
  if (cellsWith(canon, WHITE).length === 0) warnings.push({ message: "No white circles", r: 0, c: 0 });
  if (computeRooms(canon).count <= 1) warnings.push({ message: "Only one room", r: 0, c: 0 });
  return warnings;
}
