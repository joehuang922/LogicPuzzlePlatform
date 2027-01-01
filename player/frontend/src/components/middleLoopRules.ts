import { MiddleLoopCanon, MiddleLoopDot } from "../types/canon";
import { CROSS, Loop, degrees, isSingleLoop } from "./countryRoadRules";

// The loop, the marks and their player values ("h:r,c", "v:r,c", "m:r,c") are Country Road's.
export { CROSS, DOT, fromValues, toValues } from "./countryRoadRules";
export type { Loop } from "./countryRoadRules";

type Step = [number, number];
const HORIZONTAL: Step = [0, 1];
const VERTICAL: Step = [1, 0];

/** Is the segment whose middle is at doubled (dr, dc) drawn? */
function drawn(loop: Loop, dr: number, dc: number): boolean {
  return dc % 2 === 0 ? loop.h[(dr - 1) / 2]?.[dc / 2 - 1] === 1 : loop.v[dr / 2 - 1]?.[(dc - 1) / 2] === 1;
}

/** Is the dot in the middle of a cell, rather than on a line between two? */
const isCell = ({ dr, dc }: MiddleLoopDot) => dr % 2 === 1 && dc % 2 === 1;

/** The ways the line may run through a dot: across the line it sits on, or either way in a cell. */
function axes({ dr, dc }: MiddleLoopDot): Step[] {
  if (dc % 2 === 0) return [HORIZONTAL];
  return dr % 2 === 0 ? [VERTICAL] : [HORIZONTAL, VERTICAL];
}

interface Arm {
  reach: number; // segments the line already runs straight on from the dot
  limit: number; // the most it could ever run, short of a turn, a × or the border
  ends: boolean; // it turns where it has got to
}

/**
 * The line from a dot one way, in whole segments; the segment that a dot between two cells
 * sits on belongs to neither side.
 */
function arm(canon: MiddleLoopCanon, loop: Loop, marks: number[][] | null, dot: MiddleLoopDot, [sr, sc]: Step): Arm {
  const start = isCell(dot) ? 0 : 1;
  /** The cell k segments along, or with a half the middle of a segment, in doubled coordinates. */
  const at = (k: number): Step => [dot.dr + (start + 2 * k) * sr, dot.dc + (start + 2 * k) * sc];
  const turns = (k: number) => {
    const [r, c] = at(k);
    return drawn(loop, r + sc, c + sr) || drawn(loop, r - sc, c - sr);
  };
  const open = (k: number) => {
    const [r, c] = at(k);
    return r > 0 && c > 0 && r < 2 * canon.height && c < 2 * canon.width && marks?.[(r - 1) / 2]?.[(c - 1) / 2] !== CROSS;
  };
  let reach = 0;
  while (drawn(loop, ...at(reach + 0.5))) reach++;
  let limit = 0;
  while (open(limit + 1) && !turns(limit)) limit++;
  return { reach, limit, ends: turns(reach) };
}

/** The dot is the middle of a straight part that turns at both ends. */
export function dotDone(canon: MiddleLoopCanon, loop: Loop, dot: MiddleLoopDot): boolean {
  const inCell = isCell(dot);
  if (!inCell && !drawn(loop, dot.dr, dot.dc)) return false;
  return axes(dot).some(([sr, sc]) => {
    const a = arm(canon, loop, null, dot, [sr, sc]);
    const b = arm(canon, loop, null, dot, [-sr, -sc]);
    const straight = a.reach <= a.limit && b.reach <= b.limit && (!inCell || a.reach > 0);
    return straight && a.ends && b.ends && a.reach === b.reach;
  });
}

/** The dot can no longer be the middle of a straight part, whatever else is drawn. */
export function dotBroken(canon: MiddleLoopCanon, loop: Loop, marks: number[][], dot: MiddleLoopDot): boolean {
  const { dr, dc } = dot;
  const inCell = isCell(dot);
  const crossed = (r: number, c: number) => marks[(r - 1) / 2]?.[(c - 1) / 2] === CROSS;
  if (inCell && crossed(dr, dc)) return true;
  return axes(dot).every(([sr, sc]) => {
    if (!inCell && (crossed(dr + sr, dc + sc) || crossed(dr - sr, dc - sc))) return true;
    const a = arm(canon, loop, marks, dot, [sr, sc]);
    const b = arm(canon, loop, marks, dot, [-sr, -sc]);
    return Math.min(a.limit, b.limit) < Math.max(a.reach, b.reach, inCell ? 1 : 0);
  });
}

/** One closed loop, and every dot the middle of a straight part of it. */
export function validateMiddleLoop(canon: MiddleLoopCanon, loop: Loop): boolean {
  return isSingleLoop(canon.height, canon.width, loop) && canon.dots.every((dot) => dotDone(canon, loop, dot));
}

/** Dots done, over all of them. */
export function middleLoopProgress(canon: MiddleLoopCanon, loop: Loop): number {
  if (canon.dots.length === 0) return 0;
  return (canon.dots.filter((dot) => dotDone(canon, loop, dot)).length / canon.dots.length) * 100;
}

export interface Broken {
  dots: Set<string>; // "dr,dc"
  segments: Set<string>; // "h:r,c" / "v:r,c"
}

/**
 * What the drawing already breaks: dots that can't be a middle any more, the segments at a
 * cell with three or more, and a closed loop that leaves out a dot or another segment.
 */
export function brokenClues(canon: MiddleLoopCanon, loop: Loop, marks: number[][]): Broken {
  const { width, height } = canon;
  const deg = degrees(height, width, loop);
  const out: Broken = { dots: new Set(), segments: new Set() };
  for (const dot of canon.dots) if (dotBroken(canon, loop, marks, dot)) out.dots.add(`${dot.dr},${dot.dc}`);

  // Each segment with the two cells it joins.
  const segments: { key: string; ends: [number, number] }[] = [];
  loop.h.forEach((row, r) =>
    row.forEach((x, c) => x === 1 && segments.push({ key: `h:${r},${c}`, ends: [r * width + c, r * width + c + 1] }))
  );
  loop.v.forEach((row, r) =>
    row.forEach((x, c) => x === 1 && segments.push({ key: `v:${r},${c}`, ends: [r * width + c, (r + 1) * width + c] }))
  );
  const degree = (cell: number) => deg[Math.floor(cell / width)][cell % width];
  const at = new Map<number, number[]>();
  segments.forEach(({ key, ends }, i) =>
    ends.forEach((cell) => {
      at.set(cell, [...(at.get(cell) ?? []), i]);
      if (degree(cell) > 2) out.segments.add(key);
    })
  );

  const seen = new Set<number>();
  segments.forEach((_, first) => {
    if (seen.has(first)) return;
    seen.add(first);
    const piece = [first];
    for (const i of piece) {
      for (const cell of segments[i].ends) {
        for (const j of at.get(cell)!) {
          if (!seen.has(j)) {
            seen.add(j);
            piece.push(j);
          }
        }
      }
    }
    const cells = new Set(piece.flatMap((i) => segments[i].ends));
    if ([...cells].some((cell) => degree(cell) !== 2)) return;
    const keys = new Set(piece.map((i) => segments[i].key));
    const holds = ({ dr, dc }: MiddleLoopDot) => {
      if (dc % 2 === 0) return keys.has(`h:${(dr - 1) / 2},${dc / 2 - 1}`);
      if (dr % 2 === 0) return keys.has(`v:${dr / 2 - 1},${(dc - 1) / 2}`);
      return cells.has(((dr - 1) / 2) * width + (dc - 1) / 2);
    };
    if (piece.length < segments.length || !canon.dots.every(holds)) keys.forEach((key) => out.segments.add(key));
  });
  return out;
}

/** A dot may sit here: inside the board, and not on a grid corner. */
export function isDotPlace(width: number, height: number, dr: number, dc: number): boolean {
  return dr >= 1 && dc >= 1 && dr < 2 * height && dc < 2 * width && (dr % 2 === 1 || dc % 2 === 1);
}

/** The place for a dot nearest to (x, y), in cells from the board's top-left corner. */
export function nearestDotPlace(width: number, height: number, x: number, y: number): MiddleLoopDot | null {
  if (x < 0 || y < 0 || x > width || y > height) return null;
  const snap = (v: number, n: number) => Math.min(Math.max(Math.round(2 * v), 1), 2 * n - 1);
  let dr = snap(y, height);
  let dc = snap(x, width);
  if (dr % 2 === 0 && dc % 2 === 0) {
    // A corner: step to the side the click leans to most.
    if (Math.abs(2 * x - dc) >= Math.abs(2 * y - dr)) dc += 2 * x < dc ? -1 : 1;
    else dr += 2 * y < dr ? -1 : 1;
  }
  return { dr, dc };
}

export function sortDots(dots: MiddleLoopDot[]): MiddleLoopDot[] {
  return [...dots].sort((a, b) => a.dr - b.dr || a.dc - b.dc);
}

/** Add a dot, or take it away when there is one. */
export function toggleDot(canon: MiddleLoopCanon, { dr, dc }: MiddleLoopDot): MiddleLoopCanon {
  const rest = canon.dots.filter((d) => d.dr !== dr || d.dc !== dc);
  return { ...canon, dots: rest.length < canon.dots.length ? rest : sortDots([...rest, { dr, dc }]) };
}

/** Resize at the bottom / right, dropping the dots that no longer fit. */
export function resize(canon: MiddleLoopCanon, width: number, height: number): MiddleLoopCanon {
  return { width, height, dots: canon.dots.filter((d) => isDotPlace(width, height, d.dr, d.dc)) };
}

export interface MiddleLoopProblem {
  message: string;
  dr: number;
  dc: number;
}

/** What the API rejects too (semanticChecks[76]). */
export function middleLoopFormatProblems(canon: MiddleLoopCanon): MiddleLoopProblem[] {
  const out: MiddleLoopProblem[] = [];
  const seen = new Set<string>();
  for (const { dr, dc } of canon.dots) {
    const key = `${dr},${dc}`;
    if (!isDotPlace(canon.width, canon.height, dr, dc)) {
      const corner = dr % 2 === 0 && dc % 2 === 0;
      const inside = dr >= 1 && dc >= 1 && dr < 2 * canon.height && dc < 2 * canon.width;
      out.push({ message: `Dot at (${key}) is ${corner && inside ? "on a grid corner" : "not inside the board"}`, dr, dc });
    } else if (seen.has(key)) {
      out.push({ message: `Two dots at (${key})`, dr, dc });
    }
    seen.add(key);
  }
  return out;
}
