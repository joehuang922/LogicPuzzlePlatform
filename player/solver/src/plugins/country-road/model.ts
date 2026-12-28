import { Segments, SegmentModel, loopsOf, segmentsOf } from "../loop/segments";
import { Rooms, roomsOf } from "../shading/rooms";

/** Canonical Country Road (schemas/canon/country-road.json). */
export interface CountryRoadCanon {
  /** A room's number, in the cell where it is printed, or 0. */
  cells: number[][];
  /** Room walls: h below a cell, v to its right. */
  grids: { h: number[][]; v: number[][] };
}

export interface Board extends Segments, Rooms {
  /** Cell -> its room. */
  roomOf: number[];
  /** How many cells of a room the loop visits. */
  counts: { room: number; n: number }[];
  /** Neighbouring cells with a wall between. */
  walled: [number, number][];
}

export function readBoard({ cells, grids }: CountryRoadCanon): Board {
  const [rows, cols] = [cells.length, cells[0]?.length ?? 0];
  const lattice = segmentsOf(rows, cols);
  const { rooms, near } = roomsOf(rows, cols, grids);
  const roomOf: number[] = [];
  rooms.forEach((room, id) => room.forEach((x) => (roomOf[x] = id)));
  const counts = cells.flat().flatMap((n, x) => (n > 0 ? [{ room: roomOf[x], n }] : []));
  const walled = lattice.segments.filter(([a, b]) => !near[a].includes(b));
  return { ...lattice, rooms, near, roomOf, counts, walled };
}

/** Do these segments solve the board? */
export function isAnswer(board: Board, on: (s: number) => boolean): boolean {
  const { rays, segments, rooms, roomOf, counts, walled } = board;
  const used = rays.map((byDir) => byDir.filter((ray) => ray.length > 0 && on(ray[0])).length);
  if (used.some((n) => n !== 0 && n !== 2)) return false;
  const crossings = rooms.map(() => 0);
  segments.forEach(([a, b], s) => {
    if (!on(s) || roomOf[a] === roomOf[b]) return;
    crossings[roomOf[a]]++;
    crossings[roomOf[b]]++;
  });
  return (
    (rooms.length === 1 || crossings.every((n) => n === 2)) &&
    counts.every(({ room, n }) => rooms[room].filter((x) => used[x]).length === n) &&
    walled.every(([a, b]) => used[a] || used[b]) &&
    loopsOf(board, on).length === 1
  );
}

/** The rules as a plain model; the gate uses `sat.ts`. */
export function countryRoadModel(canon: CountryRoadCanon): SegmentModel<Board> {
  return new SegmentModel(readBoard(canon), isAnswer);
}
