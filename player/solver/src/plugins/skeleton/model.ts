import { SearchBudget, SearchBudgetExceeded } from "../../drivers";
import { Branch, ConstraintModel } from "../../types";

/** What Skeleton Puzzle and Number Skeleton share: a crossword shape and a list to fit in it. */
export interface SkeletonBoard {
  /** rows x cols: 1 = a cell, 0 = not. */
  cells: number[][];
  /** The list in print order, each entry as the letters written on the board. */
  entries: string[][];
}

/** One entry in its slot, in slot order. */
export interface Placement {
  /** Index into the board's entries. */
  entry: number;
  r: number;
  c: number;
  dir: "across" | "down";
}

interface Slot {
  r: number;
  c: number;
  dir: "across" | "down";
  cells: number[];
  /** Ids of the texts of its length. */
  texts: number[];
  /** Where another slot crosses it. */
  crossings: { at: number; other: number; otherAt: number }[];
}

/** Entries that read the same are one text: which copy goes where makes no difference. */
interface Text {
  letters: number[];
  /** Its copies in the list, as entry indices. */
  entries: number[];
  /** Ids of the slots of its length. */
  slots: number[];
}

interface Spec {
  slots: Slot[];
  texts: Text[];
  letterCount: number;
  deadline?: number;
}

/** Null when the slots and the list don't match by length (the API refuses those). */
function buildSpec(board: SkeletonBoard, deadline?: number): Spec | null {
  const { cells, entries } = board;
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const isCell = (r: number, c: number) => cells[r]?.[c] === 1;

  const letterIds = new Map<string, number>();
  const textOf = new Map<string, Text>();
  entries.forEach((letters, i) => {
    const ids = letters.map((ch) => letterIds.get(ch) ?? (letterIds.set(ch, letterIds.size), letterIds.size - 1));
    const known = textOf.get(ids.join());
    if (known) known.entries.push(i);
    else textOf.set(ids.join(), { letters: ids, entries: [i], slots: [] });
  });
  const texts = [...textOf.values()];

  // Across in reading order, then down: the order the player's slot numbers use.
  const slots: Slot[] = [];
  for (const dir of ["across", "down"] as const) {
    const [dr, dc] = dir === "across" ? [0, 1] : [1, 0];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!isCell(r, c) || isCell(r - dr, c - dc)) continue;
        const run: number[] = [];
        while (isCell(r + dr * run.length, c + dc * run.length)) {
          run.push((r + dr * run.length) * cols + c + dc * run.length);
        }
        if (run.length < 2) continue;
        const fitting = texts.flatMap((t, id) => (t.letters.length === run.length ? [id] : []));
        for (const id of fitting) texts[id].slots.push(slots.length);
        slots.push({ r, c, dir, cells: run, texts: fitting, crossings: [] });
      }
    }
  }
  if (slots.length === 0 || slots.length !== entries.length) return null;
  for (const slot of slots) {
    const copies = slot.texts.reduce((n, id) => n + texts[id].entries.length, 0);
    if (copies === 0 || copies !== texts[slot.texts[0]].slots.length) return null;
  }

  const first = new Map<number, { slot: number; at: number }>();
  slots.forEach((slot, s) =>
    slot.cells.forEach((x, at) => {
      const across = first.get(x);
      if (!across) return void first.set(x, { slot: s, at });
      slot.crossings.push({ at, other: across.slot, otherAt: across.at });
      slots[across.slot].crossings.push({ at: across.at, other: s, otherAt: at });
    }),
  );
  return { slots, texts, letterCount: letterIds.size, deadline };
}

/**
 * Native CSP solver for Skeleton Puzzle (type 35) and Number Skeleton (type 69). One
 * variable per slot, its domain the texts of its length. Propagated to a fixpoint:
 *
 *  - Crossings (`applyCrossings`): a text goes when its letter at a crossing is one that no
 *    text left in the crossing slot has there.
 *  - The list (`applyText`): each text fills exactly as many slots as it has copies. With
 *    that many slots settled on it the others lose it, and with only that many slots left
 *    that can take it they are settled.
 *
 * Failed-literal probing over every text of every open slot runs at construction and after
 * every search assignment.
 */
export class SkeletonModel implements ConstraintModel<Placement[]> {
  private constructor(
    private readonly spec: Spec | null, // null: a board that can't work, always dead
    private readonly alive: Uint8Array, // slot * texts + text
    private readonly count: Int32Array, // per slot: texts left
    private dead: boolean,
  ) {}

  /** `budget.deadline` also bounds the probing; throws SearchBudgetExceeded past it. */
  static fromBoard(board: SkeletonBoard, budget?: SearchBudget): SkeletonModel {
    const spec = buildSpec(board, budget?.deadline);
    if (!spec) return new SkeletonModel(null, new Uint8Array(0), new Int32Array(0), true);
    const alive = new Uint8Array(spec.slots.length * spec.texts.length);
    spec.slots.forEach((slot, s) => {
      for (const t of slot.texts) alive[s * spec.texts.length + t] = 1;
    });
    const count = Int32Array.from(spec.slots, (slot) => slot.texts.length);
    const m = new SkeletonModel(spec, alive, count, false);
    m.propagate(spec.slots.map((_, s) => s));
    return m.probe();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    return !this.dead && this.count.every((n) => n === 1);
  }

  selectBranch(): Branch | null {
    const { count } = this;
    let best = -1;
    for (let s = 0; s < count.length; s++) if (count[s] > 1 && (best < 0 || count[s] < count[best])) best = s;
    return best < 0 ? null : { id: best, candidates: this.left(best) };
  }

  assign(slot: number, text: number): SkeletonModel {
    const m = this.choose(slot, text);
    return m.dead ? m : m.probe();
  }

  /** Copies of a text are handed out in list order. */
  solution(): Placement[] {
    const { slots, texts } = this.spec!;
    const used = texts.map(() => 0);
    return slots.map(({ r, c, dir }, s) => {
      const [t] = this.left(s);
      return { entry: texts[t].entries[used[t]++], r, c, dir };
    });
  }

  // -- propagation ------------------------------------------------------------

  private has(slot: number, text: number): boolean {
    return this.alive[slot * this.spec!.texts.length + text] === 1;
  }

  private left(slot: number): number[] {
    return this.spec!.slots[slot].texts.filter((t) => this.has(slot, t));
  }

  private kill(slot: number, text: number): void {
    this.alive[slot * this.spec!.texts.length + text] = 0;
    this.count[slot]--;
  }

  private copy(): SkeletonModel {
    return new SkeletonModel(this.spec, this.alive.slice(), this.count.slice(), this.dead);
  }

  /** The slot takes `text`: its other texts go. */
  private choose(slot: number, text: number): SkeletonModel {
    const m = this.copy();
    if (!m.has(slot, text)) m.dead = true;
    else {
      for (const t of m.left(slot)) if (t !== text) m.kill(slot, t);
      m.propagate([slot]);
    }
    return m;
  }

  private without(slot: number, text: number): SkeletonModel {
    const m = this.copy();
    m.kill(slot, text);
    m.propagate([slot]);
    return m;
  }

  /** Apply both rules from the changed slots on until nothing changes, mutating this model. */
  private propagate(changed: number[]): void {
    const { slots } = this.spec!;
    const queue = new Set(changed);
    for (const s of queue) {
      queue.delete(s);
      if (this.count[s] === 0 || !this.applyCrossings(s, queue)) return void (this.dead = true);
      for (const t of slots[s].texts) if (!this.applyText(t, queue)) return void (this.dead = true);
    }
  }

  private applyCrossings(s: number, queue: Set<number>): boolean {
    const { slots, texts, letterCount } = this.spec!;
    const mine = this.left(s);
    for (const { at, other, otherAt } of slots[s].crossings) {
      const possible = new Uint8Array(letterCount);
      for (const t of mine) possible[texts[t].letters[at]] = 1;
      for (const t of slots[other].texts) {
        if (!this.has(other, t) || possible[texts[t].letters[otherAt]]) continue;
        this.kill(other, t);
        queue.add(other);
      }
      if (this.count[other] === 0) return false;
    }
    return true;
  }

  private applyText(t: number, queue: Set<number>): boolean {
    const { slots, entries } = this.spec!.texts[t];
    let able = 0;
    let settled = 0;
    for (const s of slots) {
      if (!this.has(s, t)) continue;
      able++;
      if (this.count[s] === 1) settled++;
    }
    if (able < entries.length || settled > entries.length) return false;
    if (settled === able) return true;
    if (settled === entries.length) {
      for (const s of slots) {
        if (!this.has(s, t) || this.count[s] === 1) continue;
        this.kill(s, t);
        queue.add(s);
      }
    } else if (able === entries.length) {
      for (const s of slots) {
        if (!this.has(s, t) || this.count[s] === 1) continue;
        for (const u of this.left(s)) if (u !== t) this.kill(s, u);
        queue.add(s);
      }
    }
    return true;
  }

  /** Failed-literal probing over every text of every open slot, to a fixpoint. */
  private probe(): SkeletonModel {
    const { slots, deadline } = this.spec!;
    let m: SkeletonModel = this;
    for (let changed = true; changed && !m.dead; ) {
      changed = false;
      for (let s = 0; s < slots.length && !m.dead; s++) {
        for (const t of slots[s].texts) {
          if (m.dead || m.count[s] <= 1) break;
          if (!m.has(s, t)) continue;
          if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(0);
          if (m.choose(s, t).dead) {
            m = m.without(s, t);
            changed = true;
          }
        }
      }
    }
    return m;
  }
}
