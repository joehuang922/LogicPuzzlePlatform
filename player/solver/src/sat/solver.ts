import { SearchBudgetExceeded } from "../drivers";

/**
 * A small CDCL SAT solver (MiniSat lineage) for puzzle types whose rules don't propagate
 * far enough for plain backtracking, Number Link first: the drivers' search re-explores
 * the same dead ends in every branch, while clause learning records why a guess failed
 * and never tries that combination again anywhere.
 *
 * Variables are 0..n-1. A literal is `2 * v` (v true) or `2 * v + 1` (v false); see
 * {@link lit}. Clauses may be added between solves (blocking clauses, lazy cuts), and
 * clauses learnt so far stay valid since clauses are only ever added.
 *
 * Pieces, as in MiniSat 2.2: two watched literals per clause, each watch carrying a
 * blocker literal; first-UIP conflict analysis with recursive minimization; VSIDS
 * variable order on a binary heap with phase saving; Luby restarts (100 conflicts per
 * unit); learnt clauses ranked by activity (bumped when they take part in a conflict),
 * the less active half dropped once they pass a limit that starts at a third of the
 * clauses and grows 10% on a geometric conflict schedule. Every clause lives in one
 * Int32Array arena (no per-clause object to chase), compacted when half of it is garbage.
 *
 * Measured on Number Link 15x15s (2026-12): the arena, blockers and recursive
 * minimization took the conflict rate from ~3k/s to ~20k/s; ranking learnt clauses by
 * activity instead of LBD halved the conflicts needed under this schedule. Did worse
 * (measured over 5 seeds x 13 boards): Glucose LBD restarts, Glucose's reduction schedule,
 * keeping nearly every learnt clause, CaDiCaL-style target phases (much worse) and
 * rephasing, protecting low-LBD learnt clauses from reduction (glue, or a used-lately tier),
 * special-cased binary watches. Over shuffled variable orders it needs fewer conflicts
 * than MiniSat 2.2 on those boards; see docs/auto-solve for the comparison.
 */

/** Tuning knobs; the defaults are what the gate uses. */
export interface SatOptions {
  /** Floor of the learnt-clause limit (tests lower it to exercise reduction). Default 2000. */
  minLearnts?: number;
  /**
   * Seed for tiny random initial variable activities (a different but equally valid
   * search order). Default 0: no randomness, so the gate is reproducible.
   */
  seed?: number;
  /** Give up, as at the deadline, after this many conflicts in all. Default: never. */
  maxConflicts?: number;
}

/** Arena header: [size, flags, activity (float32 bits)], then the literals. */
const HDR = 3;
const LEARNT = 1;
const DELETED = 2;

export class SatSolver {
  private nVars = 0;
  /** Per literal: 1 true, -1 false, 0 unassigned. */
  private val = new Int8Array(0);
  private level = new Int32Array(0);
  /** Per var: the arena ref of the clause that implied it, or -1 (decision / level-0 fact). */
  private reason = new Int32Array(0);
  private activity = new Float64Array(0);
  /** Per var: last value it held (phase saving); 0 = false. */
  private phase = new Uint8Array(0);
  private seen = new Uint8Array(0);

  /** Clause arena; a clause is referred to by the offset of its header. */
  private mem = new Int32Array(1 << 16);
  private memTop = 0;
  private wasted = 0;
  /** Arena refs of the learnt clauses still alive. */
  private learnts: number[] = [];
  /**
   * watches[l]: clauses watching literal l (triggered when l turns false), as flat
   * (clause ref, blocker literal) pairs: a true blocker means the clause is satisfied
   * and propagation skips it without reading the clause. Each list is an Int32Array
   * with its length in `watchSize` (doubling when full): shrinking a plain array by
   * setting its length made V8 trim and regrow it, ~20% of the time on Number Link.
   */
  private watches: Int32Array[] = [];
  private watchSize = new Int32Array(0);

  private trail = new Int32Array(0);
  private trailSize = 0;
  private trailLim: number[] = [];
  private qhead = 0;

  private heap: number[] = [];
  private heapPos = new Int32Array(0);
  private varInc = 1;

  private unsat = false;
  /** Conflicts so far (all solves), for tests and tuning. */
  conflicts = 0;
  private readonly maxConflicts: number;
  /** The arena viewed as floats, for clause activities. */
  private memF = new Float32Array(this.mem.buffer);
  private claInc = 1;
  /** Learnt-clause limit (0 until the first solve sets it), and its growth schedule. */
  private maxLearnts = 0;
  private adjustConfl = 100;
  private adjustLeft = 100;

  private readonly minLearnts: number;
  private rngState: number;

  constructor(options: SatOptions = {}) {
    this.minLearnts = options.minLearnts ?? 2000;
    this.rngState = options.seed ?? 0;
    this.maxConflicts = options.maxConflicts ?? Infinity;
  }

  /** mulberry32 in [0, 1). */
  private random(): number {
    let t = (this.rngState = (this.rngState + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Add `count` fresh variables; returns the first one's index. */
  newVars(count: number): number {
    const first = this.nVars;
    const n = this.nVars + count;
    // Per-variable arrays grow by doubling: encodings add variables one at a time (a
    // 25x25 Number Link has ~20k), and regrowing every array per call was quadratic.
    if (n > this.reason.length) {
      const cap = Math.max(n, 2 * this.reason.length, 64);
      const grow = <T extends Int8Array | Int32Array | Float64Array | Uint8Array>(a: T, size: number, fill = 0): T => {
        const b = new (a.constructor as { new (n: number): T })(size);
        b.set(a);
        if (fill) b.fill(fill as never, a.length);
        return b;
      };
      this.val = grow(this.val, 2 * cap);
      this.level = grow(this.level, cap);
      this.reason = grow(this.reason, cap, -1);
      this.activity = grow(this.activity, cap);
      this.phase = grow(this.phase, cap);
      this.seen = grow(this.seen, cap);
      this.heapPos = grow(this.heapPos, cap, -1);
      this.trail = grow(this.trail, cap);
      this.watchSize = grow(this.watchSize, 2 * cap);
    }
    for (let v = first; v < n; v++) {
      this.watches.push(new Int32Array(8), new Int32Array(8));
    }
    this.nVars = n;
    if (this.rngState !== 0) for (let v = first; v < n; v++) this.activity[v] = this.random() * 1e-5;
    for (let v = first; v < n; v++) this.heapInsert(v);
    return first;
  }

  get varCount(): number {
    return this.nVars;
  }

  /** The value of `v` in the last model (true / false). */
  value(v: number): boolean {
    return this.val[2 * v] === 1;
  }

  /**
   * Add a clause (literals OR'ed). Allowed before a solve and between solves (the solver
   * is back at level 0 then). Returns false once the formula is known unsatisfiable.
   */
  addClause(lits: number[]): boolean {
    if (this.unsat) return false;
    this.cancelUntil(0);
    const out: number[] = [];
    for (const l of [...new Set(lits)].sort((a, b) => a - b)) {
      // Sorted, a literal's complement (2v, 2v + 1) is the last one kept, if any: linear,
      // where a scan of `out` made a long clause (a Double Choco cell in 5k rooms) quadratic.
      if (this.val[l] === 1 || out[out.length - 1] === (l ^ 1)) return true; // satisfied / tautology
      if (this.val[l] === -1) continue; // false at level 0
      out.push(l);
    }
    if (out.length === 0) return !(this.unsat = true);
    if (out.length === 1) {
      this.enqueue(out[0], -1);
      if (this.propagate() >= 0) this.unsat = true;
      return !this.unsat;
    }
    this.attach(out, false);
    return true;
  }

  /**
   * Search for a model. True: satisfiable (read it with {@link value}); false: not.
   * Throws {@link SearchBudgetExceeded} once `deadline` (a `Date.now()` instant) passes.
   *
   * `assumptions` are literals taken as true for this call only: false then means no
   * model satisfies them (without them there may be one). What is learnt on the way holds
   * without them, so it speeds up later calls.
   */
  solve(deadline?: number, assumptions: number[] = []): boolean {
    if (this.unsat) return false;
    this.cancelUntil(0);
    if (this.propagate() >= 0) return !(this.unsat = true);
    if (this.maxLearnts === 0) this.maxLearnts = Math.max(this.clauseCount() / 3, this.minLearnts);
    for (let restart = 0; ; restart++) {
      const result = this.search(100 * luby(restart), deadline, assumptions);
      if (result !== 0) return result === 1;
    }
  }

  // -- search -------------------------------------------------------------------

  /** 1 sat, -1 unsat (under the assumptions), 0 restart. */
  private search(conflictLimit: number, deadline: number | undefined, assumptions: number[]): number {
    let conflictsHere = 0;
    for (;;) {
      const confl = this.propagate();
      if (confl >= 0) {
        this.conflicts++;
        conflictsHere++;
        const late = deadline !== undefined && (this.conflicts & 63) === 0 && Date.now() >= deadline;
        if (late || this.conflicts >= this.maxConflicts) {
          throw new SearchBudgetExceeded(this.conflicts);
        }
        if (this.trailLim.length === 0) {
          this.unsat = true;
          return -1;
        }
        const [clause, backLevel] = this.analyze(confl);
        this.cancelUntil(backLevel);
        if (clause.length === 1) this.enqueue(clause[0], -1);
        else {
          const cr = this.attach(clause, true);
          this.bumpClause(cr);
          this.enqueue(clause[0], cr);
        }
        this.varInc /= 0.95;
        this.claInc /= 0.999;
        if (--this.adjustLeft === 0) {
          this.adjustConfl *= 1.5;
          this.adjustLeft = Math.floor(this.adjustConfl);
          this.maxLearnts *= 1.1;
        }
        continue;
      }
      if (conflictsHere >= conflictLimit) {
        this.cancelUntil(0);
        return 0;
      }
      if (this.learnts.length - this.trailSize >= this.maxLearnts) this.reduceLearnts();
      // Assumptions are the first decisions, one level each (an empty one when already true).
      if (this.trailLim.length < assumptions.length) {
        const l = assumptions[this.trailLim.length];
        if (this.val[l] === -1) return -1;
        this.trailLim.push(this.trailSize);
        if (this.val[l] === 0) this.enqueue(l, -1);
        continue;
      }
      const v = this.pickBranch();
      if (v < 0) return 1; // every variable assigned, no conflict
      this.trailLim.push(this.trailSize);
      this.enqueue(2 * v + (this.phase[v] ? 0 : 1), -1);
    }
  }

  private pickBranch(): number {
    while (this.heap.length > 0) {
      const v = this.heapPop();
      if (this.val[2 * v] === 0) return v;
    }
    return -1;
  }

  private enqueue(l: number, from: number): void {
    const v = l >> 1;
    this.val[l] = 1;
    this.val[l ^ 1] = -1;
    this.level[v] = this.trailLim.length;
    this.reason[v] = from;
    this.trail[this.trailSize++] = l;
  }

  /** Unit propagation over the watches; the conflicting clause's ref, or -1. */
  private propagate(): number {
    const { val, mem, watches, watchSize, trail } = this;
    while (this.qhead < this.trailSize) {
      const falseLit = trail[this.qhead++] ^ 1;
      // Pushes below go to other literals' lists (q is not false), so `ws` stays valid.
      const ws = watches[falseLit];
      const n = watchSize[falseLit];
      let i = 0;
      let j = 0;
      while (i < n) {
        const cr = ws[i];
        const blocker = ws[i + 1];
        i += 2;
        if (val[blocker] === 1) {
          ws[j++] = cr;
          ws[j++] = blocker;
          continue;
        }
        const base = cr + HDR;
        if (mem[base] === falseLit) {
          mem[base] = mem[base + 1];
          mem[base + 1] = falseLit;
        }
        const first = mem[base];
        if (first !== blocker && val[first] === 1) {
          ws[j++] = cr;
          ws[j++] = first;
          continue;
        }
        const end = base + mem[cr];
        let moved = false;
        for (let k = base + 2; k < end; k++) {
          const q = mem[k];
          if (val[q] !== -1) {
            mem[base + 1] = q;
            mem[k] = falseLit;
            this.watch(q, cr, first);
            moved = true;
            break;
          }
        }
        if (moved) continue;
        ws[j++] = cr;
        ws[j++] = first;
        if (val[first] === -1) {
          while (i < n) ws[j++] = ws[i++];
          watchSize[falseLit] = j;
          this.qhead = this.trailSize;
          return cr;
        }
        this.enqueue(first, cr);
      }
      watchSize[falseLit] = j;
    }
    return -1;
  }

  /** First-UIP learning: [clause (asserting literal first), backjump level]. */
  private analyze(confl: number): [number[], number] {
    const { seen, level, reason, trail, mem } = this;
    const current = this.trailLim.length;
    const out: number[] = [0];
    let pathC = 0;
    let p = -1;
    let idx = this.trailSize - 1;
    for (;;) {
      const base = confl + HDR;
      const end = base + mem[confl];
      if (mem[confl + 1] & LEARNT) this.bumpClause(confl);
      for (let k = p === -1 ? base : base + 1; k < end; k++) {
        const q = mem[k];
        const v = q >> 1;
        if (seen[v] || level[v] === 0) continue;
        this.bump(v);
        seen[v] = 1;
        if (level[v] >= current) pathC++;
        else out.push(q);
      }
      while (!seen[trail[idx] >> 1]) idx--;
      p = trail[idx--];
      confl = reason[p >> 1];
      seen[p >> 1] = 0;
      if (--pathC === 0) break;
    }
    out[0] = p ^ 1;
    // Recursive minimization (MiniSat): drop a literal implied by the others through any
    // chain of reasons. `abstract` (levels hashed to 32 bits) prunes chains that would
    // have to reach a level no kept literal is on.
    let abstract = 0;
    for (let i = 1; i < out.length; i++) abstract |= 1 << (level[out[i] >> 1] & 31);
    const toClear = this.toClear;
    toClear.length = 0;
    const kept = [out[0]];
    for (let i = 1; i < out.length; i++) {
      if (reason[out[i] >> 1] < 0 || !this.redundant(out[i], abstract)) kept.push(out[i]);
    }
    for (const q of out) seen[q >> 1] = 0;
    for (const q of toClear) seen[q >> 1] = 0;
    // Backjump to the second-highest level; that literal goes to slot 1 (watched).
    let back = 0;
    if (kept.length > 1) {
      let best = 1;
      for (let i = 2; i < kept.length; i++) if (level[kept[i] >> 1] > level[kept[best] >> 1]) best = i;
      [kept[1], kept[best]] = [kept[best], kept[1]];
      back = level[kept[1] >> 1];
    }
    return [kept, back];
  }

  /** Literals marked seen by {@link redundant}, cleared by analyze. */
  private toClear: number[] = [];
  private stack: number[] = [];

  /** Whether `p` (false, with a reason) follows from the seen literals via reasons alone. */
  private redundant(p: number, abstract: number): boolean {
    const { seen, level, reason, mem, toClear, stack } = this;
    const top = toClear.length;
    stack.length = 0;
    stack.push(p);
    while (stack.length > 0) {
      const r = reason[stack.pop()! >> 1];
      const end = r + HDR + mem[r];
      for (let k = r + HDR + 1; k < end; k++) {
        const q = mem[k];
        const u = q >> 1;
        if (seen[u] || level[u] === 0) continue;
        if (reason[u] >= 0 && (abstract & (1 << (level[u] & 31))) !== 0) {
          seen[u] = 1;
          stack.push(q);
          toClear.push(q);
        } else {
          for (let j = top; j < toClear.length; j++) seen[toClear[j] >> 1] = 0;
          toClear.length = top;
          return false;
        }
      }
    }
    return true;
  }

  private cancelUntil(target: number): void {
    if (this.trailLim.length <= target) return;
    const stop = this.trailLim[target];
    for (let i = this.trailSize - 1; i >= stop; i--) {
      const l = this.trail[i];
      const v = l >> 1;
      this.phase[v] = l & 1 ? 0 : 1;
      this.val[l] = 0;
      this.val[l ^ 1] = 0;
      this.reason[v] = -1;
      if (this.heapPos[v] < 0) this.heapInsert(v);
    }
    this.trailSize = stop;
    this.trailLim.length = target;
    this.qhead = stop;
  }

  // -- clause arena -------------------------------------------------------------

  private clauseCount(): number {
    let n = 0;
    for (let cr = 0; cr < this.memTop; cr += HDR + this.mem[cr]) if (!(this.mem[cr + 1] & DELETED)) n++;
    return n;
  }

  private attach(lits: number[], learnt: boolean): number {
    const need = this.memTop + HDR + lits.length;
    if (need > this.mem.length) {
      const grown = new Int32Array(Math.max(need, 2 * this.mem.length));
      grown.set(this.mem.subarray(0, this.memTop));
      this.mem = grown;
      this.memF = new Float32Array(grown.buffer);
    }
    const cr = this.memTop;
    const { mem } = this;
    mem[cr] = lits.length;
    mem[cr + 1] = learnt ? LEARNT : 0;
    this.memF[cr + 2] = 0;
    for (let k = 0; k < lits.length; k++) mem[cr + HDR + k] = lits[k];
    this.memTop = need;
    if (learnt) this.learnts.push(cr);
    this.watch(lits[0], cr, lits[1]);
    this.watch(lits[1], cr, lits[0]);
    return cr;
  }

  /** Append (clause ref, blocker) to literal l's watch list. */
  private watch(l: number, cr: number, blocker: number): void {
    let ws = this.watches[l];
    const size = this.watchSize[l];
    if (size + 2 > ws.length) {
      const grown = new Int32Array(2 * ws.length);
      grown.set(ws);
      this.watches[l] = ws = grown;
    }
    ws[size] = cr;
    ws[size + 1] = blocker;
    this.watchSize[l] = size + 2;
  }

  private bumpClause(cr: number): void {
    const f = this.memF;
    if ((f[cr + 2] += this.claInc) > 1e20) {
      for (const c of this.learnts) f[c + 2] *= 1e-20;
      this.claInc *= 1e-20;
    }
  }

  /** Drop the less active half of the learnt clauses, keeping binaries and reasons. */
  private reduceLearnts(): void {
    const { mem, memF, reason, val } = this;
    const candidates: number[] = [];
    for (const cr of this.learnts) {
      if (mem[cr] <= 2) continue;
      const l0 = mem[cr + HDR];
      if (reason[l0 >> 1] === cr && val[l0] === 1) continue; // locked
      candidates.push(cr);
    }
    candidates.sort((a, b) => memF[a + 2] - memF[b + 2]);
    for (let i = 0; i < candidates.length / 2; i++) {
      const cr = candidates[i];
      mem[cr + 1] |= DELETED;
      this.wasted += HDR + mem[cr];
    }
    this.learnts = this.learnts.filter((cr) => !(mem[cr + 1] & DELETED));
    // Sweep the deleted clauses out of the watch lists (a true blocker would keep them).
    for (let l = 0; l < this.watches.length; l++) {
      const ws = this.watches[l];
      const n = this.watchSize[l];
      let j = 0;
      for (let i = 0; i < n; i += 2) {
        if (!(mem[ws[i] + 1] & DELETED)) {
          ws[j++] = ws[i];
          ws[j++] = ws[i + 1];
        }
      }
      this.watchSize[l] = j;
    }
    if (this.wasted > this.memTop / 2) this.compact();
  }

  /** Copy the live clauses to a fresh arena and rewrite every ref (watches, reasons, learnts). */
  private compact(): void {
    const old = this.mem;
    const mem = new Int32Array(Math.max(1 << 16, 2 * (this.memTop - this.wasted)));
    // Each live clause's new ref goes in its old header's activity slot once copied.
    let top = 0;
    for (let cr = 0; cr < this.memTop; cr += HDR + old[cr]) {
      if (old[cr + 1] & DELETED) continue;
      const len = HDR + old[cr];
      mem.set(old.subarray(cr, cr + len), top);
      old[cr + 2] = top;
      top += len;
    }
    for (let l = 0; l < this.watches.length; l++) {
      const ws = this.watches[l];
      for (let i = 0; i < this.watchSize[l]; i += 2) ws[i] = old[ws[i] + 2];
    }
    for (let v = 0; v < this.nVars; v++) if (this.reason[v] >= 0) this.reason[v] = old[this.reason[v] + 2];
    this.learnts = this.learnts.map((cr) => old[cr + 2]);
    this.mem = mem;
    this.memF = new Float32Array(mem.buffer);
    this.memTop = top;
    this.wasted = 0;
  }

  // -- VSIDS heap (max-heap on activity) ------------------------------------------

  private bump(v: number): void {
    if ((this.activity[v] += this.varInc) > 1e100) {
      for (let u = 0; u < this.nVars; u++) this.activity[u] *= 1e-100;
      this.varInc *= 1e-100;
    }
    if (this.heapPos[v] >= 0) this.siftUp(this.heapPos[v]);
  }

  private heapInsert(v: number): void {
    this.heapPos[v] = this.heap.length;
    this.heap.push(v);
    this.siftUp(this.heap.length - 1);
  }

  private heapPop(): number {
    const { heap, heapPos } = this;
    const top = heap[0];
    const last = heap.pop()!;
    heapPos[top] = -1;
    if (heap.length > 0) {
      heap[0] = last;
      heapPos[last] = 0;
      this.siftDown(0);
    }
    return top;
  }

  private siftUp(i: number): void {
    const { heap, heapPos, activity } = this;
    const v = heap[i];
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (activity[heap[parent]] >= activity[v]) break;
      heap[i] = heap[parent];
      heapPos[heap[i]] = i;
      i = parent;
    }
    heap[i] = v;
    heapPos[v] = i;
  }

  private siftDown(i: number): void {
    const { heap, heapPos, activity } = this;
    const v = heap[i];
    for (;;) {
      let child = 2 * i + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && activity[heap[child + 1]] > activity[heap[child]]) child++;
      if (activity[heap[child]] <= activity[v]) break;
      heap[i] = heap[child];
      heapPos[heap[i]] = i;
      i = child;
    }
    heap[i] = v;
    heapPos[v] = i;
  }
}

/** The literal "v is true" (or "v is false" when `negated`). */
export function lit(v: number, negated = false): number {
  return 2 * v + (negated ? 1 : 0);
}

/** Luby sequence 1, 1, 2, 1, 1, 2, 4, ... (0-based). */
function luby(i: number): number {
  let size = 1;
  let seq = 0;
  while (size < i + 1) {
    seq++;
    size = 2 * size + 1;
  }
  let x = i;
  while (size - 1 !== x) {
    size = (size - 1) >> 1;
    seq--;
    x %= size;
  }
  return 2 ** seq;
}

/** Clauses for "exactly k of `lits` are true" (small sets: every bad subset excluded). */
export function exactly(solver: SatSolver, lits: number[], k: number): boolean {
  const n = lits.length;
  if (k < 0 || k > n) return solver.addClause([]);
  // At most k: no k+1 of them all true. At least k: no n-k+1 of them all false.
  const subsets = (size: number, f: (s: number[]) => boolean): boolean => {
    const pick: number[] = [];
    const rec = (start: number): boolean => {
      if (pick.length === size) return f(pick);
      // Stop where too few literals remain to fill the subset: unpruned, "at least 1 of
      // 27" walked all 2^27 partial subsets (a 25x25 Number Link's colour clauses).
      for (let i = start; i <= n - (size - pick.length); i++) {
        pick.push(lits[i]);
        if (!rec(i + 1)) return false;
        pick.pop();
      }
      return true;
    };
    return rec(0);
  };
  if (k + 1 <= n && !subsets(k + 1, (s) => solver.addClause(s.map((l) => l ^ 1)))) return false;
  if (k > 0 && !subsets(n - k + 1, (s) => solver.addClause([...s]))) return false;
  return true;
}
