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
 * Pieces: two watched literals per clause; first-UIP conflict analysis with local
 * minimization; VSIDS variable order on a binary heap with phase saving; Luby restarts
 * (100 conflicts per unit); learnt clauses ranked by LBD (literal block distance), the
 * worse half dropped (glue clauses, LBD <= 2, kept) when they outgrow a limit that rises
 * 5% per restart. Measured on Number Link: Glucose-style LBD restarts and a tighter
 * reduction schedule (first at 2000 conflicts, every 300 more) both did worse; these
 * instances are small enough that keeping learnt clauses pays.
 */
export class SatSolver {
  private nVars = 0;
  /** Per literal: 1 true, -1 false, 0 unassigned. */
  private val = new Int8Array(0);
  private level = new Int32Array(0);
  /** Per var: the clause that implied it, or -1 (decision / level 0 fact). */
  private reason = new Int32Array(0);
  private activity = new Float64Array(0);
  /** Per var: last value it held (phase saving); 0 = false. */
  private phase = new Uint8Array(0);
  private seen = new Uint8Array(0);

  private clauses: (Int32Array | null)[] = [];
  private learnt: Uint8Array = new Uint8Array(0);
  private lbd: Int32Array = new Int32Array(0);
  private learntCount = 0;
  /** watches[l]: clauses watching literal l (triggered when l turns false). */
  private watches: number[][] = [];

  private trail: number[] = [];
  private trailLim: number[] = [];
  private qhead = 0;

  private heap: number[] = [];
  private heapPos = new Int32Array(0);
  private varInc = 1;

  private unsat = false;
  /** Per level: stamp for counting a clause's distinct levels (LBD). */
  private levelStamp = new Int32Array(0);
  private stamp = 0;
  /** Conflicts so far (all solves), for tests and tuning. */
  conflicts = 0;

  /** Add `count` fresh variables; returns the first one's index. */
  newVars(count: number): number {
    const first = this.nVars;
    const n = this.nVars + count;
    const grow = <T extends Int8Array | Int32Array | Float64Array | Uint8Array>(a: T, size: number, fill = 0): T => {
      const b = new (a.constructor as { new (n: number): T })(size);
      b.set(a);
      if (fill) b.fill(fill as never, a.length);
      return b;
    };
    this.val = grow(this.val, 2 * n);
    this.level = grow(this.level, n);
    this.reason = grow(this.reason, n, -1);
    this.activity = grow(this.activity, n);
    this.phase = grow(this.phase, n);
    this.seen = grow(this.seen, n);
    this.heapPos = grow(this.heapPos, n, -1);
    for (let v = first; v < n; v++) {
      this.watches.push([], []);
    }
    this.nVars = n;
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
      if (this.val[l] === 1 || out.includes(l ^ 1)) return true; // satisfied / tautology
      if (this.val[l] === -1) continue; // false at level 0
      out.push(l);
    }
    if (out.length === 0) return !(this.unsat = true);
    if (out.length === 1) {
      this.enqueue(out[0], -1);
      if (this.propagate() >= 0) this.unsat = true;
      return !this.unsat;
    }
    this.attach(Int32Array.from(out), false, 0);
    return true;
  }

  /**
   * Search for a model. True: satisfiable (read it with {@link value}); false: not.
   * Throws {@link SearchBudgetExceeded} once `deadline` (a `Date.now()` instant) passes.
   */
  solve(deadline?: number): boolean {
    if (this.unsat) return false;
    this.cancelUntil(0);
    if (this.propagate() >= 0) return !(this.unsat = true);
    let maxLearnts = Math.max(this.clauses.length / 3, 2000);
    for (let restart = 0; ; restart++) {
      const result = this.search(100 * luby(restart), deadline, maxLearnts);
      if (result !== 0) return result === 1;
      maxLearnts *= 1.05;
    }
  }

  // -- search -------------------------------------------------------------------

  /** 1 sat, -1 unsat, 0 restart. */
  private search(conflictLimit: number, deadline: number | undefined, maxLearnts: number): number {
    let conflictsHere = 0;
    for (;;) {
      const confl = this.propagate();
      if (confl >= 0) {
        this.conflicts++;
        conflictsHere++;
        if (deadline !== undefined && (this.conflicts & 63) === 0 && Date.now() >= deadline) {
          throw new SearchBudgetExceeded(this.conflicts);
        }
        if (this.trailLim.length === 0) {
          this.unsat = true;
          return -1;
        }
        const [clause, backLevel, lbd] = this.analyze(confl);
        this.cancelUntil(backLevel);
        if (clause.length === 1) this.enqueue(clause[0], -1);
        else {
          const ci = this.attach(clause, true, lbd);
          this.enqueue(clause[0], ci);
        }
        this.varInc /= 0.95;
        continue;
      }
      if (conflictsHere >= conflictLimit) {
        this.cancelUntil(0);
        return 0;
      }
      if (this.learntCount - this.trail.length >= maxLearnts) this.reduceLearnts();
      const v = this.pickBranch();
      if (v < 0) return 1; // every variable assigned, no conflict
      this.trailLim.push(this.trail.length);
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
    this.trail.push(l);
  }

  /** Unit propagation over the watches; the conflicting clause's index, or -1. */
  private propagate(): number {
    const { val, clauses, watches } = this;
    while (this.qhead < this.trail.length) {
      const p = this.trail[this.qhead++];
      const falseLit = p ^ 1;
      const ws = watches[falseLit];
      let i = 0;
      let j = 0;
      while (i < ws.length) {
        const ci = ws[i++];
        const c = clauses[ci];
        if (c === null) continue; // deleted: drop the watch
        if (c[0] === falseLit) {
          c[0] = c[1];
          c[1] = falseLit;
        }
        if (val[c[0]] === 1) {
          ws[j++] = ci;
          continue;
        }
        let moved = false;
        for (let k = 2; k < c.length; k++) {
          if (val[c[k]] !== -1) {
            c[1] = c[k];
            c[k] = falseLit;
            watches[c[1]].push(ci);
            moved = true;
            break;
          }
        }
        if (moved) continue;
        ws[j++] = ci;
        if (val[c[0]] === -1) {
          while (i < ws.length) ws[j++] = ws[i++];
          ws.length = j;
          this.qhead = this.trail.length;
          return ci;
        }
        this.enqueue(c[0], ci);
      }
      ws.length = j;
    }
    return -1;
  }

  /** First-UIP learning: [clause (asserting literal first), backjump level, LBD]. */
  private analyze(confl: number): [Int32Array, number, number] {
    const { seen, level, reason, trail } = this;
    const current = this.trailLim.length;
    const out: number[] = [0];
    let pathC = 0;
    let p = -1;
    let idx = trail.length - 1;
    for (;;) {
      const c = this.clauses[confl]!;
      for (let j = p === -1 ? 0 : 1; j < c.length; j++) {
        const q = c[j];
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
    // Local minimization: drop a literal its own reason already implies.
    const kept = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const v = out[i] >> 1;
      const r = reason[v];
      let redundant = r >= 0;
      if (redundant) {
        const c = this.clauses[r]!;
        for (let k = 1; k < c.length; k++) {
          const u = c[k] >> 1;
          if (!seen[u] && level[u] > 0) {
            redundant = false;
            break;
          }
        }
      }
      if (!redundant) kept.push(out[i]);
    }
    for (const q of out) seen[q >> 1] = 0;
    // Backjump to the second-highest level; that literal goes to slot 1 (watched).
    let back = 0;
    if (kept.length > 1) {
      let best = 1;
      for (let i = 2; i < kept.length; i++) if (level[kept[i] >> 1] > level[kept[best] >> 1]) best = i;
      [kept[1], kept[best]] = [kept[best], kept[1]];
      back = level[kept[1] >> 1];
    }
    if (this.levelStamp.length <= current) {
      const grown = new Int32Array(2 * current + 16);
      grown.set(this.levelStamp);
      this.levelStamp = grown;
    }
    const mark = ++this.stamp;
    let lbd = 0;
    for (const q of kept) {
      const lv = level[q >> 1];
      if (this.levelStamp[lv] !== mark) {
        this.levelStamp[lv] = mark;
        lbd++;
      }
    }
    return [Int32Array.from(kept), back, lbd];
  }

  private cancelUntil(target: number): void {
    if (this.trailLim.length <= target) return;
    const stop = this.trailLim[target];
    for (let i = this.trail.length - 1; i >= stop; i--) {
      const l = this.trail[i];
      const v = l >> 1;
      this.phase[v] = l & 1 ? 0 : 1;
      this.val[l] = 0;
      this.val[l ^ 1] = 0;
      this.reason[v] = -1;
      if (this.heapPos[v] < 0) this.heapInsert(v);
    }
    this.trail.length = stop;
    this.trailLim.length = target;
    this.qhead = stop;
  }

  private attach(c: Int32Array, learnt: boolean, lbd: number): number {
    const ci = this.clauses.length;
    this.clauses.push(c);
    if (ci >= this.learnt.length) {
      const size = Math.max(64, 2 * this.learnt.length);
      const l = new Uint8Array(size);
      l.set(this.learnt);
      this.learnt = l;
      const b = new Int32Array(size);
      b.set(this.lbd);
      this.lbd = b;
    }
    this.learnt[ci] = learnt ? 1 : 0;
    this.lbd[ci] = lbd;
    if (learnt) this.learntCount++;
    this.watches[c[0]].push(ci);
    this.watches[c[1]].push(ci);
    return ci;
  }

  /** Drop the worse half of the learnt clauses (by LBD), keeping glue (LBD <= 2) and reasons. */
  private reduceLearnts(): void {
    const candidates: number[] = [];
    for (let ci = 0; ci < this.clauses.length; ci++) {
      const c = this.clauses[ci];
      if (c === null || !this.learnt[ci] || this.lbd[ci] <= 2) continue;
      const v = c[0] >> 1;
      if (this.reason[v] === ci && this.val[c[0]] === 1) continue; // locked
      candidates.push(ci);
    }
    candidates.sort((a, b) => this.lbd[b] - this.lbd[a] || this.clauses[b]!.length - this.clauses[a]!.length);
    for (let i = 0; i < candidates.length / 2; i++) {
      this.clauses[candidates[i]] = null;
      this.learntCount--;
    }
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
      for (let i = start; i < n; i++) {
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
