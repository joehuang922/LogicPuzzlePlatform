/**
 * Question relay groups (docs/relay/relay.md): consecutive sudoku-family questions of
 * one collection linked by label cells. A label cell of one question holds the same
 * digit as the cell with the same letter in the next one; that digit was carried over
 * and is a given there. A group only describes the chain: every member is a standalone
 * puzzle, so nothing a puzzle needs lives in the group.
 *
 * This module is the pure part: the members' shape, and the chain's problems against
 * the members' puzzles. A problem is a hard block on saving a group.
 */

export type RelayRole = "in" | "out";

export interface RelayLabelCell {
  /** One capital letter. */
  label: string;
  /** 0-based row and column; combo sudoku uses whole-board cells (3y + r, 3x + c). */
  r: number;
  c: number;
  /** `out`: the digit leaves this question; `in`: it was carried into it (a given). */
  role: RelayRole;
}

export interface RelayMember {
  puzzleId: string;
  labels: RelayLabelCell[];
}

/** What the chain check needs to know about a member's puzzle. */
export interface MemberPuzzle {
  id: string;
  title: string | null;
  puzzleType: number;
  srcCollection: number | null;
  deleted: boolean;
  canon: unknown;
  /** The saved unique solution; null when the solver hasn't proven one. */
  solution: unknown | null;
}

/** Sudoku-family types: sudoku, combo, unequal, zigzag, chain, diagonal, joint,
 * framed, calc, diff-one and arrow sudoku. */
export const RELAY_TYPES = new Set([1, 2, 29, 52, 53, 63, 64, 65, 66, 67, 72]);
const COMBO_SUDOKU = 2;

/** The members of a request body, or the reason they can't be read. */
export function parseMembers(raw: unknown): { members: RelayMember[] } | { error: string } {
  if (!Array.isArray(raw) || raw.length === 0) return { error: "members must be a non-empty list" };
  const members: RelayMember[] = [];
  for (const [i, m] of raw.entries()) {
    const where = `members[${i}]`;
    if (typeof m !== "object" || m === null) return { error: `${where} must be an object` };
    const { puzzleId, labels } = m as { puzzleId?: unknown; labels?: unknown };
    if (typeof puzzleId !== "string" || !puzzleId) return { error: `${where}.puzzleId is required` };
    if (!Array.isArray(labels)) return { error: `${where}.labels must be a list` };
    const cells: RelayLabelCell[] = [];
    for (const [j, l] of labels.entries()) {
      const at = `${where}.labels[${j}]`;
      const { label, r, c, role } = (l ?? {}) as Record<string, unknown>;
      if (typeof label !== "string" || !/^[A-Z]$/.test(label)) return { error: `${at}.label must be one capital letter` };
      if (!Number.isInteger(r) || (r as number) < 0 || !Number.isInteger(c) || (c as number) < 0) {
        return { error: `${at}: r and c must be whole numbers from 0` };
      }
      if (role !== "in" && role !== "out") return { error: `${at}.role must be "in" or "out"` };
      cells.push({ label, r: r as number, c: c as number, role });
    }
    members.push({ puzzleId, labels: cells });
  }
  return { members };
}

/**
 * The digit at whole-board cell (r, c) of a sudoku-family canon (its givens, 0 when
 * empty) or solution; undefined when the cell isn't on the board. Combo sudoku keeps one
 * grid per subboard (`hints` in the canon, `answers` in the solution) placed by room.
 */
export function cellDigit(puzzleType: number, repr: unknown, r: number, c: number): number | undefined {
  if (typeof repr !== "object" || repr === null) return undefined;
  if (puzzleType === COMBO_SUDOKU) {
    const subboards = (repr as { subboards?: unknown }).subboards;
    if (!Array.isArray(subboards)) return undefined;
    for (const sb of subboards as { x: number; y: number; hints?: number[][]; answers?: number[][] }[]) {
      const grid = sb.hints ?? sb.answers;
      const v = grid?.[r - 3 * sb.y]?.[c - 3 * sb.x];
      if (typeof v === "number") return v;
    }
    return undefined;
  }
  const v = (repr as { hints?: number[][] }).hints?.[r]?.[c];
  return typeof v === "number" ? v : undefined;
}

function name(p: MemberPuzzle | undefined, id: string): string {
  return p?.title?.trim() || id;
}

/**
 * Everything wrong with a chain of `members` (in order) for a group of `srcCollection`.
 * Empty when it can be saved. `puzzles` maps the members' ids to their puzzles (a
 * missing id is reported).
 */
export function chainProblems(
  members: RelayMember[],
  puzzles: Map<string, MemberPuzzle>,
  srcCollection: number
): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    const p = puzzles.get(m.puzzleId);
    const who = name(p, m.puzzleId);
    if (seen.has(m.puzzleId)) problems.push(`${who} is in the chain twice`);
    seen.add(m.puzzleId);
    if (!p) {
      problems.push(`Puzzle ${m.puzzleId} doesn't exist`);
      continue;
    }
    if (p.deleted) problems.push(`${who} is deleted`);
    if (p.srcCollection !== srcCollection) problems.push(`${who} is not in this collection`);
    if (!RELAY_TYPES.has(p.puzzleType)) problems.push(`${who} is not a sudoku-family puzzle`);
    const cells = new Set<string>();
    const letters = new Set<string>();
    for (const l of m.labels) {
      if (cellDigit(p.puzzleType, p.canon, l.r, l.c) === undefined) {
        problems.push(`${who}: label ${l.label} (row ${l.r + 1}, column ${l.c + 1}) is off the board`);
      }
      if (cells.has(`${l.r},${l.c}`)) problems.push(`${who}: two labels on row ${l.r + 1}, column ${l.c + 1}`);
      if (letters.has(l.label)) problems.push(`${who}: label ${l.label} twice`);
      cells.add(`${l.r},${l.c}`);
      letters.add(l.label);
    }
  }

  // Each letter: an `out` on one board and an `in` on a later one. An `out` with no
  // partner is allowed on the last board only (the chain continues later); an `in`
  // with no partner never is (its source question must be in the chain).
  const byLetter = new Map<string, { index: number; label: RelayLabelCell }[]>();
  members.forEach((m, index) =>
    m.labels.forEach((label) => byLetter.set(label.label, [...(byLetter.get(label.label) ?? []), { index, label }]))
  );
  const last = members.length - 1;
  for (const [letter, uses] of [...byLetter].sort(([a], [b]) => a.localeCompare(b))) {
    if (uses.length > 2) {
      problems.push(`Label ${letter} is on ${uses.length} boards; a label links two`);
      continue;
    }
    if (uses.length === 1) {
      const { index, label } = uses[0];
      const who = name(puzzles.get(members[index].puzzleId), members[index].puzzleId);
      if (label.role === "in") problems.push(`Label ${letter} on ${who} has no source board in the chain`);
      else if (index !== last) problems.push(`Label ${letter} on ${who} has no board to carry it to`);
      continue;
    }
    const [from, to] = uses;
    if (from.index === to.index) continue; // reported above
    if (from.label.role !== "out" || to.label.role !== "in") {
      problems.push(`Label ${letter}: the earlier board must give it ("out") and the later one take it ("in")`);
      continue;
    }
    const src = puzzles.get(members[from.index].puzzleId);
    const dst = puzzles.get(members[to.index].puzzleId);
    if (!src || !dst) continue;
    const srcWho = name(src, src.id);
    const dstWho = name(dst, dst.id);
    if (src.solution == null || dst.solution == null) {
      const unsolved = [src, dst].filter((p) => p.solution == null).map((p) => name(p, p.id));
      problems.push(`Label ${letter}: ${unsolved.join(" and ")} has no verified solution`);
      continue;
    }
    const carried = cellDigit(src.puzzleType, src.solution, from.label.r, from.label.c);
    const landed = cellDigit(dst.puzzleType, dst.solution, to.label.r, to.label.c);
    const given = cellDigit(dst.puzzleType, dst.canon, to.label.r, to.label.c);
    if (carried === undefined || landed === undefined) continue; // off the board: reported above
    if (carried !== landed) {
      problems.push(`Label ${letter}: ${srcWho} gives ${carried} but ${dstWho} has ${landed} there`);
    } else if (given !== carried) {
      problems.push(`Label ${letter}: ${dstWho} must have the carried ${carried} as a given there`);
    }
  }
  return problems;
}
