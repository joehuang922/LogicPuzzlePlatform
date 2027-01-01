/**
 * Question relays (docs/relay): a sudoku-family board can mark a cell with a
 * boxed letter whose digit is carried from the question before it. The parser
 * blanks such cells and reports them as relay labels.
 */

import { gate } from "@puzzle/solver";

/** A relay label cell: its letter ("?" when unread) and 0-based row and column. */
export interface RelayLabel {
  label: string;
  r: number;
  c: number;
}

/**
 * The notice for a board parsed on its own (batch upload, New Question): its
 * label cells are blank, so it may have several solutions until the carried
 * digit is added. Null when the board has no labels.
 */
export function relayLabelNotice(labels: RelayLabel[] | undefined): string | null {
  if (!labels?.length) return null;
  const list = [...labels]
    .sort((a, b) => a.r - b.r || a.c - b.c)
    .map((l) => `${l.label} at row ${l.r + 1}, column ${l.c + 1}`)
    .join("; ");
  return (
    `Relay labels: ${list}. A label cell holds a digit carried from another question, ` +
    "so it is left blank: add the digit as a given, or the board may not have one solution."
  );
}

// ---------------------------------------------------------------------------
// The relay page (/admin/relay): ordering, label problems, roles and linking.
// ---------------------------------------------------------------------------

/** Sudoku-family types, the ones relays come in (as in the API's relayGroups.ts). */
export const RELAY_TYPES = [1, 2, 29, 52, 53, 63, 64, 65, 66, 67, 72];
const COMBO_SUDOKU = 2;

export type RelayRole = "in" | "out";
export interface RoledLabel extends RelayLabel {
  role: RelayRole;
}

/** A board as arranged on the relay page: its labels, and its question number if read. */
export interface ArrangedBoard {
  id: string;
  labels: RelayLabel[];
  number?: number | null;
}

/** The question number in a title such as "No. 164" or "Q164", if any. */
export function questionNumber(title: string | null | undefined): number | null {
  const m = title?.match(/\d+/);
  return m ? Number(m[0]) : null;
}

/**
 * The board order the labels suggest: each relay is followed from one board to the
 * next through the letters they share, starting at an end of it: the board holding a
 * letter carried in from an earlier group, else the end with the earliest letter.
 * Relays come in order of their first question number; boards with no shared letter
 * keep their place by question number.
 */
export function suggestOrder(boards: ArrangedBoard[], carried: ReadonlySet<string> = new Set()): string[] {
  const byId = new Map(boards.map((b) => [b.id, b]));
  const holders = new Map<string, string[]>();
  for (const b of boards) for (const l of b.labels) holders.set(l.label, [...(holders.get(l.label) ?? []), b.id]);
  const neighbours = (id: string): { id: string; letter: string }[] =>
    byId.get(id)!.labels
      .flatMap((l) => (holders.get(l.label) ?? []).filter((o) => o !== id).map((o) => ({ id: o, letter: l.label })))
      .sort((a, b) => a.letter.localeCompare(b.letter));
  const num = (id: string) => byId.get(id)!.number ?? Number.POSITIVE_INFINITY;
  const minLetter = (id: string) => byId.get(id)!.labels.map((l) => l.label).sort()[0] ?? "~";

  // Group boards into relays: boards sharing a letter belong together.
  const seen = new Set<string>();
  const relays: string[][] = [];
  for (const b of boards) {
    if (seen.has(b.id)) continue;
    const members: string[] = [];
    const stack = [b.id];
    seen.add(b.id);
    while (stack.length) {
      const id = stack.pop()!;
      members.push(id);
      for (const n of neighbours(id)) if (!seen.has(n.id)) (seen.add(n.id), stack.push(n.id));
    }
    relays.push(members);
  }

  const ordered = relays.map((members) => {
    const degree = (id: string) => new Set(neighbours(id).map((n) => n.id)).size;
    const start = [...members].sort((a, b) => {
      const ca = byId.get(a)!.labels.some((l) => carried.has(l.label)) ? 0 : 1;
      const cb = byId.get(b)!.labels.some((l) => carried.has(l.label)) ? 0 : 1;
      return ca - cb || Math.min(degree(a), 2) - Math.min(degree(b), 2) ||
        minLetter(a).localeCompare(minLetter(b)) || num(a) - num(b);
    })[0];
    const chain = [start];
    const visited = new Set(chain);
    for (let at = start; ; ) {
      const next = neighbours(at).find((n) => !visited.has(n.id));
      if (!next) break;
      chain.push(next.id);
      visited.add(next.id);
      at = next.id;
    }
    // Whatever the walk missed (a relay that isn't a simple chain), by number.
    chain.push(...members.filter((id) => !visited.has(id)).sort((a, b) => num(a) - num(b)));
    return chain;
  });
  ordered.sort((a, b) => Math.min(...a.map(num)) - Math.min(...b.map(num)) || minLetter(a[0]).localeCompare(minLetter(b[0])));
  return ordered.flat();
}

export interface LabelProblem {
  /** The board it is on, if one. */
  boardId?: string;
  message: string;
  /** Blocks parsing and creating; otherwise shown as a warning. */
  blocking: boolean;
}

/**
 * The label problems of boards in `order`. `carried` holds the letters an earlier,
 * saved group hands to this batch (continuing it). `name` names a board in messages.
 */
export function labelProblems(
  order: ArrangedBoard[],
  carried: ReadonlySet<string> = new Set(),
  name: (b: ArrangedBoard) => string = (b) => b.id,
): LabelProblem[] {
  const problems: LabelProblem[] = [];
  const uses = new Map<string, number[]>();
  order.forEach((b, i) => {
    const cells = new Set<string>();
    const letters = new Set<string>();
    for (const l of b.labels) {
      if (!/^[A-Z]$/.test(l.label)) {
        problems.push({ boardId: b.id, blocking: true, message: `${name(b)}: a label at row ${l.r + 1}, column ${l.c + 1} has no letter; tap it to set one` });
        continue;
      }
      const cell = `${l.r},${l.c}`;
      if (cells.has(cell)) problems.push({ boardId: b.id, blocking: true, message: `${name(b)}: two labels on row ${l.r + 1}, column ${l.c + 1}` });
      if (letters.has(l.label)) problems.push({ boardId: b.id, blocking: true, message: `${name(b)}: label ${l.label} twice` });
      // A letter counts once per board, so a doubled letter isn't also an orphan.
      if (!letters.has(l.label)) uses.set(l.label, [...(uses.get(l.label) ?? []), i]);
      cells.add(cell);
      letters.add(l.label);
    }
  });
  const last = order.length - 1;
  for (const [letter, at] of [...uses].sort(([a], [b]) => a.localeCompare(b))) {
    const total = at.length + (carried.has(letter) ? 1 : 0);
    if (total > 2) {
      problems.push({ blocking: true, message: `Label ${letter} is on ${total} boards${carried.has(letter) ? " (counting the group being continued)" : ""}; a label links two` });
    } else if (total === 1) {
      const b = order[at[0]];
      problems.push(
        at[0] === last
          ? { boardId: b.id, blocking: false, message: `Label ${letter} on ${name(b)} (the last board) is carried to a question not in this batch` }
          : { boardId: b.id, blocking: true, message: `Label ${letter} on ${name(b)} is on no other board: upload the board it pairs with, or add its label by hand` },
      );
    }
  }
  return problems;
}

/**
 * Each board's labels with roles from the order: of a letter's two boards the earlier
 * gives it ("out"), the later takes it ("in"). A letter carried from the group being
 * continued is "in"; any other unpaired one "out".
 */
export function rolesFromOrder(order: ArrangedBoard[], carried: ReadonlySet<string> = new Set()): RoledLabel[][] {
  const first = new Map<string, number>();
  const count = new Map<string, number>();
  order.forEach((b, i) => b.labels.forEach((l) => {
    if (!first.has(l.label)) first.set(l.label, i);
    count.set(l.label, (count.get(l.label) ?? 0) + 1);
  }));
  return order.map((b, i) =>
    b.labels.map((l) => ({
      ...l,
      role: carried.has(l.label) ? "in" : count.get(l.label)! > 1 && first.get(l.label) !== i ? "in" : "out",
    })),
  );
}

/** The digit at whole-board cell (r, c) of a sudoku-family canon (0 when empty) or
 * solution; undefined off the board. Combo sudoku places its subboards by room. */
export function cellDigit(puzzleType: number, repr: unknown, r: number, c: number): number | undefined {
  if (typeof repr !== "object" || repr === null) return undefined;
  if (puzzleType === COMBO_SUDOKU) {
    const subboards = (repr as { subboards?: { x: number; y: number; hints?: number[][]; answers?: number[][] }[] }).subboards;
    for (const sb of subboards ?? []) {
      const v = (sb.hints ?? sb.answers)?.[r - 3 * sb.y]?.[c - 3 * sb.x];
      if (typeof v === "number") return v;
    }
    return undefined;
  }
  const v = (repr as { hints?: number[][] }).hints?.[r]?.[c];
  return typeof v === "number" ? v : undefined;
}

/** A copy of `canon` with whole-board cell (r, c) set to `digit` (0 blanks it), in
 * every combo subboard that covers it. */
export function withCell<T>(puzzleType: number, canon: T, r: number, c: number, digit: number): T {
  const copy = JSON.parse(JSON.stringify(canon));
  if (puzzleType === COMBO_SUDOKU) {
    for (const sb of (copy.subboards ?? []) as { x: number; y: number; hints: number[][] }[]) {
      const row = sb.hints?.[r - 3 * sb.y];
      if (row && c - 3 * sb.x >= 0 && c - 3 * sb.x < row.length) row[c - 3 * sb.x] = digit;
    }
  } else if (copy.hints?.[r] && c < copy.hints[r].length) {
    copy.hints[r][c] = digit;
  }
  return copy;
}

export type Verdict = "unique" | "multiple" | "none" | "unknown";
/** The registration gate as linkRelay's solver (the one the API checks boards with). */
export const gateSolve: SolveFn = (puzzleType, canon) => {
  const g = gate(puzzleType, canon);
  return g && { verdict: g.verdict, solution: g.solution };
};

export type SolveFn = (puzzleType: number, canon: unknown) => { verdict: Verdict; solution: unknown | null } | null;

export interface LinkInput {
  id: string;
  puzzleType: number;
  canon: unknown;
  labels: RoledLabel[];
}

export type LinkStatus = "solved" | "waiting" | "conflict" | "none" | "multiple" | "unknown";

export interface LinkedBoard {
  id: string;
  status: LinkStatus;
  /** The canon to create: label cells blank, each "in" label's carried digit a given. */
  canon: unknown;
  solution: unknown | null;
  /** Digit of each label letter on this board, where known. */
  digits: Record<string, number>;
  message?: string;
}

/**
 * Carry the digits along the chain. Every label cell starts blank; then, until
 * nothing changes, every board unique with its current givens is solved, and each of
 * its "out" labels' digits becomes a given of the board taking it. A board ends
 * solved; waiting (a carried-in digit isn't known, and it has several solutions
 * without it); conflict (two boards that are each unique disagree on a label: one of
 * them was misread); or with no solution, several, or unknown (the solver timed out).
 * `carried` holds digits handed in by the group being continued.
 */
export function linkRelay(boards: LinkInput[], solve: SolveFn, carried: ReadonlyMap<string, number> = new Map()): LinkedBoard[] {
  const known = new Map(carried);
  const state = boards.map((b) => {
    let canon = b.canon;
    for (const l of b.labels) canon = withCell(b.puzzleType, canon, l.r, l.c, 0);
    return { ...b, base: canon, canon, status: null as LinkStatus | null, solution: null as unknown, message: undefined as string | undefined, tried: -1 };
  });
  const giverOf = (letter: string) => state.findIndex((o) => o.labels.some((x) => x.label === letter && x.role === "out"));
  const conflict = (i: number, message: string) => {
    state[i].status = "conflict";
    state[i].message = state[i].message ? `${state[i].message}; ${message}` : message;
  };

  for (let changed = true; changed; ) {
    changed = false;
    state.forEach((b, i) => {
      if (b.status !== null && b.status !== "waiting") return;
      const ins = b.labels.filter((l) => l.role === "in");
      const knownIns = ins.filter((l) => known.has(l.label));
      if (b.tried === knownIns.length) return; // nothing new since the last try
      b.tried = knownIns.length;
      for (const l of knownIns) b.canon = withCell(b.puzzleType, b.canon, l.r, l.c, known.get(l.label)!);
      let result: ReturnType<SolveFn>;
      try {
        result = solve(b.puzzleType, b.canon);
      } catch (e) {
        // One board the solver can't handle (a malformed edit) doesn't stop the rest.
        b.status = "unknown";
        b.message = `the solver failed on this board: ${e instanceof Error ? e.message : String(e)}`;
        return;
      }
      const allKnown = knownIns.length === ins.length;
      if (!result) {
        b.status = "unknown";
        b.message = "no solver for this type";
      } else if (result.verdict === "unique") {
        b.status = "solved";
        b.solution = result.solution;
        changed = true;
        for (const l of b.labels) {
          const d = cellDigit(b.puzzleType, b.solution, l.r, l.c);
          if (d === undefined) continue;
          if (l.role === "out") {
            known.set(l.label, d);
            // Its taker was already unique without it: the two must agree.
            const taker = state.findIndex((o, j) => j !== i && o.status === "solved" && o.labels.some((x) => x.label === l.label && x.role === "in"));
            if (taker >= 0) {
              const t = state[taker];
              const x = t.labels.find((x) => x.label === l.label)!;
              const there = cellDigit(t.puzzleType, t.solution, x.r, x.c);
              if (there !== d) {
                const msg = `label ${l.label} is ${d} on the board giving it but ${there} on the board taking it`;
                conflict(i, msg);
                conflict(taker, msg);
              } else {
                t.canon = withCell(t.puzzleType, t.canon, x.r, x.c, d);
              }
            }
          }
        }
      } else if (result.verdict === "none") {
        // Unique without the carried digits: it disagrees with the board giving them.
        let alone: ReturnType<SolveFn> = null;
        try {
          alone = knownIns.length ? solve(b.puzzleType, b.base) : null;
        } catch {
          alone = null;
        }
        const disagree = alone?.verdict === "unique"
          ? knownIns.filter((l) => cellDigit(b.puzzleType, alone.solution, l.r, l.c) !== known.get(l.label))
          : [];
        if (alone?.verdict === "unique" && disagree.length) {
          for (const l of disagree) {
            const msg = `label ${l.label} is ${known.get(l.label)} on the board giving it but ${cellDigit(b.puzzleType, alone.solution, l.r, l.c)} here`;
            conflict(i, msg);
            const g = giverOf(l.label);
            if (g >= 0) conflict(g, msg);
          }
        } else {
          b.status = "none";
          b.message = knownIns.length ? "no solution with the carried digits: this board or an earlier one was misread" : "no solution: misread clues";
        }
      } else if (allKnown) {
        b.status = result.verdict;
        b.message = result.verdict === "multiple" ? "several solutions even with the carried digits" : "the solver timed out";
      } else {
        b.status = "waiting";
        b.message = `needs ${ins.filter((l) => !known.has(l.label)).map((l) => l.label).join(", ")} from an earlier board`;
      }
    });
  }

  return state.map((b) => {
    const digits: Record<string, number> = {};
    for (const l of b.labels) {
      const d = b.solution != null ? cellDigit(b.puzzleType, b.solution, l.r, l.c) : l.role === "in" ? known.get(l.label) : undefined;
      if (d) digits[l.label] = d;
    }
    // A board solved before its carried-in digit was known: write the digit in, so the
    // saved board has it as a given (the conflict check above made sure it agrees).
    let canon = b.canon;
    if (b.status === "solved") {
      for (const l of b.labels) if (l.role === "in" && digits[l.label]) canon = withCell(b.puzzleType, canon, l.r, l.c, digits[l.label]);
    }
    return { id: b.id, status: b.status ?? "waiting", canon, solution: b.solution, digits, message: b.message };
  });
}

/** The puzzle size to store: N x N, or a combo's whole layout (subboards placed by room). */
export function relayDimensions(puzzleType: number, canon: unknown): { width?: number; height?: number } {
  const c = canon as { hints?: unknown[]; subboards?: { x: number; y: number }[] };
  if (puzzleType === COMBO_SUDOKU && c.subboards?.length) {
    return { width: 3 * Math.max(...c.subboards.map((b) => b.x)) + 9, height: 3 * Math.max(...c.subboards.map((b) => b.y)) + 9 };
  }
  const n = Array.isArray(c.hints) ? c.hints.length : undefined;
  return { width: n, height: n };
}

/** A letter an earlier, saved group hands on: its digit (null when the giving puzzle
 * has no proven solution) and the puzzle giving it. */
export interface CarriedLetter {
  label: string;
  digit: number | null;
  fromId: string;
  fromTitle: string;
}

/**
 * What continuing a saved group starts from: each "out" label no member takes, with
 * its digit from the giving puzzle's saved solution; and every letter the group
 * already uses (a new board can't reuse a paired one).
 */
export function carriedFromGroup(
  members: { puzzleId: string; labels: RoledLabel[] }[],
  puzzles: { id: string; title?: string | null; puzzleType?: number; solutionRepr?: unknown; missing?: boolean }[],
): { carried: CarriedLetter[]; used: Set<string> } {
  const used = new Set<string>();
  const taken = new Set<string>();
  for (const m of members) for (const l of m.labels) (used.add(l.label), l.role === "in" && taken.add(l.label));
  const carried: CarriedLetter[] = [];
  for (const m of members) {
    const p = puzzles.find((x) => x.id === m.puzzleId);
    for (const l of m.labels) {
      if (l.role !== "out" || taken.has(l.label)) continue;
      const d = p && !p.missing && p.puzzleType != null && p.solutionRepr != null ? cellDigit(p.puzzleType, p.solutionRepr, l.r, l.c) : undefined;
      carried.push({ label: l.label, digit: d ? d : null, fromId: m.puzzleId, fromTitle: p?.title?.trim() || m.puzzleId });
    }
  }
  return { carried, used };
}
