/**
 * Number Skeleton / Nansuke (type 69) rules, shared by the board, editor, extractor,
 * progress and tests.
 *
 * Cells: 1 = a white cell, 0 = a black block. Slots are Skeleton Puzzle's: maximal across
 * or down runs of 2+ white cells, numbered across first in reading order, then down, from
 * the canon alone. The player places whole numbers: userValues "p:<slot>" -> number index + 1.
 */
import { NumberSkeletonCanon, NumberSkeletonPlacement } from "../types/canon";
import { Slot, isCell } from "./skeletonPuzzleRules";

export { findSlots, slotsAt, isCell, countCells, placementsFromValues } from "./skeletonPuzzleRules";
export type { Slot, Dir } from "./skeletonPuzzleRules";

export const DIGITS = /^[0-9]+$/;

/**
 * The digit in each cell, "" where no placed number covers it. A cell covered by two
 * numbers that disagree (only possible from a hand-edited answer) holds the across one's.
 */
export function boardGrid(canon: NumberSkeletonCanon, slots: Slot[], placed: Map<number, number>): string[][] {
  const grid = canon.cells.map((row) => row.map(() => ""));
  for (const slot of [...slots].reverse()) {
    const n = placed.get(slot.index);
    if (n === undefined) continue;
    const digits = canon.numbers[n];
    slot.cells.forEach(([r, c], i) => {
      grid[r][c] = digits[i] ?? "";
    });
  }
  return grid;
}

/** Numbers that could go in [slot]: its length, unused elsewhere, agreeing with digits already there. */
export function candidates(canon: NumberSkeletonCanon, slots: Slot[], placed: Map<number, number>, slot: Slot): number[] {
  const others = new Map(placed);
  others.delete(slot.index);
  const used = new Set(others.values());
  const grid = boardGrid(canon, slots, others);
  return canon.numbers.flatMap((n, i) => {
    if (used.has(i) || n.length !== slot.length) return [];
    const fits = slot.cells.every(([r, c], k) => grid[r][c] === "" || grid[r][c] === n[k]);
    return fits ? [i] : [];
  });
}

export function filledCells(canon: NumberSkeletonCanon, slots: Slot[], placed: Map<number, number>): number {
  return boardGrid(canon, slots, placed).flat().filter((ch) => ch !== "").length;
}

/** Every number placed once, every slot filled, and crossing numbers agree. */
export function isSolved(canon: NumberSkeletonCanon, slots: Slot[], placed: Map<number, number>): boolean {
  if (slots.length === 0 || placed.size !== slots.length || canon.numbers.length !== slots.length) return false;
  if (new Set(placed.values()).size !== placed.size) return false;
  const seen = new Map<string, string>();
  for (const slot of slots) {
    const n = placed.get(slot.index);
    if (n === undefined) return false;
    const digits = canon.numbers[n];
    if (digits.length !== slot.length) return false;
    for (let k = 0; k < slot.length; k++) {
      const key = slot.cells[k].join(",");
      const prev = seen.get(key);
      if (prev !== undefined && prev !== digits[k]) return false;
      seen.set(key, digits[k]);
    }
  }
  return true;
}

export function placementsToAnswer(slots: Slot[], placed: Map<number, number>): NumberSkeletonPlacement[] {
  return slots.flatMap((s) => {
    const n = placed.get(s.index);
    return n === undefined ? [] : [{ number: n, r: s.r, c: s.c, dir: s.dir }];
  });
}

/** userValues "p:<slot>" -> number index + 1 from a saved answer, matching slots by start cell and direction. */
export function valuesFromAnswer(slots: Slot[], placements: NumberSkeletonPlacement[] | undefined): Record<string, number> {
  const values: Record<string, number> = {};
  for (const p of placements ?? []) {
    const slot = slots.find((s) => s.r === p.r && s.c === p.c && s.dir === p.dir);
    if (slot && Number.isInteger(p.number) && p.number >= 0) values[`p:${slot.index}`] = p.number + 1;
  }
  return values;
}

/** Format problems: block create/save (the API's semanticChecks rejects the same). */
export function formatProblems(canon: NumberSkeletonCanon, slots: Slot[]): string[] {
  const problems: string[] = [];
  const slotLengths = new Map<number, number>();
  for (const s of slots) slotLengths.set(s.length, (slotLengths.get(s.length) ?? 0) + 1);
  const lengths = new Map<number, number>();
  canon.numbers.forEach((n, i) => {
    if (!DIGITS.test(n)) problems.push(`Number ${i + 1} "${n}" must be digits only`);
    else if (n.length < 2) problems.push(`Number ${i + 1} "${n}" is under 2 digits`);
    lengths.set(n.length, (lengths.get(n.length) ?? 0) + 1);
  });
  const all = [...new Set([...slotLengths.keys(), ...lengths.keys()])].sort((a, b) => a - b);
  for (const len of all) {
    const s = slotLengths.get(len) ?? 0;
    const w = lengths.get(len) ?? 0;
    if (s !== w) problems.push(`${s} slot${s === 1 ? "" : "s"} of length ${len} but ${w} number${w === 1 ? "" : "s"} of ${len} digit${len === 1 ? "" : "s"}`);
  }
  return problems;
}

/** Overridable misread warnings: white cells in no slot. */
export function warnings(canon: NumberSkeletonCanon, slots: Slot[]): string[] {
  const covered = new Set(slots.flatMap((s) => s.cells.map(([r, c]) => `${r},${c}`)));
  const out: string[] = [];
  canon.cells.forEach((row, r) => row.forEach((_, c) => {
    if (isCell(canon.cells, r, c) && !covered.has(`${r},${c}`)) out.push(`R${r + 1}C${c + 1} is a white cell in no slot`);
  }));
  return out;
}

/** Parse the editor's number text: one number per line, spaces dropped, blank lines skipped. */
export function parseNumberLines(text: string): string[] {
  return text.split("\n").map((line) => line.replace(/\s+/g, "")).filter((line) => line.length > 0);
}
