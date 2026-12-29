import { SearchBudget, SearchBudgetExceeded } from "../../drivers";
import { Branch, ConstraintModel } from "../../types";

/** Canonical Hell Golf representation, mirroring the frontend `HellGolfCanon`. */
export interface HellGolfCanon {
  /** rows x cols, 1 = lake: a ball may slide over it but not stop on it. */
  lakes: number[][];
  /** A ball's first move is `n` cells long, each later one a cell shorter. */
  balls: { r: number; c: number; n: number }[];
  goals: [number, number][] | number[][];
}

/** The answer shape (HellGolfAnswer): each ball's stops, from its origin to its goal. */
export interface HellGolfSolution {
  trails: { path: [number, number][] }[];
}

/** One complete trail of a ball. */
interface Trail {
  ball: number;
  /** Origin, then the cell each move ends on; the last one is a goal. */
  stops: number[];
  /** Every cell it occupies: the stops and the cells it slides over. */
  cells: number[];
}

interface Spec {
  cols: number;
  cellCount: number;
  ballCount: number;
  goals: number[];
  trails: Trail[];
  /** Ball -> its trail ids. */
  ballTrails: number[][];
  /** Cell -> the ids of the trails occupying it. */
  cellTrails: number[][];
}

/** More trails than this in total: give up rather than run out of memory (print has ~60). */
const MAX_TRAILS = 200_000;

/** List every trail each ball could take on its own, or null when the board can't work. */
function buildSpec(canon: HellGolfCanon, budget?: SearchBudget): Spec | null {
  const rows = canon.lakes.length;
  const cols = canon.lakes[0]?.length ?? 0;
  const cellCount = rows * cols;
  const lake = canon.lakes.flat();
  const inside = (r: number, c: number) => r >= 0 && c >= 0 && r < rows && c < cols;
  const origins = new Set<number>();
  const goals = new Set<number>();
  for (const { r, c } of canon.balls) if (inside(r, c)) origins.add(r * cols + c);
  for (const [r, c] of canon.goals) if (inside(r, c)) goals.add(r * cols + c);
  // Balls and goals pair up, each on a cell of its own.
  if (origins.size === 0 || origins.size !== canon.balls.length) return null;
  if (goals.size !== canon.goals.length || goals.size !== origins.size) return null;
  for (const g of goals) if (origins.has(g)) return null;

  /**
   * The cells a move of `len` from x in direction d covers, or null when it isn't allowed:
   * it leaves the board, stops on a lake, or meets a ball's origin or a goal on the way.
   */
  const slide = (x: number, d: number, len: number): number[] | null => {
    const dr = [-1, 1, 0, 0][d];
    const dc = [0, 0, -1, 1][d];
    const r = Math.floor(x / cols);
    const c = x % cols;
    if (!inside(r + dr * len, c + dc * len)) return null;
    const cells: number[] = [];
    for (let i = 1; i <= len; i++) {
      const y = (r + dr * i) * cols + c + dc * i;
      if (origins.has(y) || (i < len && goals.has(y))) return null;
      cells.push(y);
    }
    return lake[cells[len - 1]] ? null : cells;
  };

  // canReach(x, n): a ball on x whose next move is n cells can get to a goal, its own
  // earlier trail aside. Prunes the listing below to branches that lead somewhere.
  const memo = new Map<number, boolean>();
  const canReach = (x: number, n: number): boolean => {
    if (goals.has(x)) return true;
    if (n === 0) return false;
    const key = n * cellCount + x;
    let known = memo.get(key);
    if (known === undefined) {
      known = false;
      for (let d = 0; d < 4 && !known; d++) {
        const cells = slide(x, d, n);
        if (cells && canReach(cells[n - 1], n - 1)) known = true;
      }
      memo.set(key, known);
    }
    return known;
  };

  const trails: Trail[] = [];
  const ballTrails: number[][] = [];
  const onTrail = new Uint8Array(cellCount);
  let steps = 0;
  canon.balls.forEach((ball, b) => {
    const mine: number[] = [];
    const origin = ball.r * cols + ball.c;
    const stops = [origin];
    const cells = [origin];
    const extend = (x: number, n: number) => {
      steps++;
      if (budget?.deadline !== undefined && steps % 256 === 0 && Date.now() >= budget.deadline) {
        throw new SearchBudgetExceeded(steps);
      }
      if (goals.has(x)) {
        if (trails.length >= MAX_TRAILS) throw new SearchBudgetExceeded(steps);
        mine.push(trails.length);
        trails.push({ ball: b, stops: [...stops], cells: [...cells] });
        return;
      }
      if (n === 0) return;
      for (let d = 0; d < 4; d++) {
        const move = slide(x, d, n);
        if (!move || move.some((y) => onTrail[y]) || !canReach(move[n - 1], n - 1)) continue;
        for (const y of move) onTrail[y] = 1;
        stops.push(move[n - 1]);
        cells.push(...move);
        extend(move[n - 1], n - 1);
        cells.length -= n;
        stops.pop();
        for (const y of move) onTrail[y] = 0;
      }
    };
    // A move longer than the board is impossible, whatever number was read.
    if (ball.n < Math.max(rows, cols)) extend(origin, ball.n);
    ballTrails.push(mine);
  });

  const cellTrails: number[][] = Array.from({ length: cellCount }, () => []);
  trails.forEach((t, id) => {
    for (const x of t.cells) cellTrails[x].push(id);
  });
  return { cols, cellCount, ballCount: canon.balls.length, goals: [...goals], trails, ballTrails, cellTrails };
}

/**
 * Native CSP solver for Hell Golf (puzzle type 19). One variable per ball, its domain the
 * complete trails it could take if it were alone: print leaves a dozen at most, since a
 * number fixes the length of every move. Propagated to a fixpoint:
 *
 *  - Balls (`applyBall`): no trail left is a dead end. A cell on every remaining trail of
 *    a ball is that ball's, so other balls' trails over it go. With one trail left that is
 *    all of it.
 *  - Goals (`applyGoal`): a goal no trail ends on is a dead end; if only one ball can still
 *    reach it, that ball's other trails go.
 *
 * With one trail per ball these leave no two sharing a cell, so every goal is some ball's:
 * `isSolved` only needs the counts. Failed-literal probing over every live trail runs at
 * construction and after every search assignment.
 */
export class HellGolfModel implements ConstraintModel<HellGolfSolution> {
  private constructor(
    private readonly spec: Spec | null, // null: a board that can't work, always dead
    private readonly alive: Uint8Array, // per trail
    private readonly count: Int32Array, // per ball: live trails
    private readonly dead: boolean,
  ) {}

  /** `budget` bounds the listing of trails; throws SearchBudgetExceeded past it. */
  static fromCanon(canon: HellGolfCanon, budget?: SearchBudget): HellGolfModel {
    const spec = buildSpec(canon, budget);
    if (!spec) return new HellGolfModel(null, new Uint8Array(0), new Int32Array(0), true);
    const count = Int32Array.from(spec.ballTrails, (l) => l.length);
    return new HellGolfModel(spec, new Uint8Array(spec.trails.length).fill(1), count, false).propagate().probe(budget);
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
    for (let b = 0; b < count.length; b++) if (count[b] > 1 && (best < 0 || count[b] < count[best])) best = b;
    if (best < 0) return null;
    return { id: best, candidates: this.spec!.ballTrails[best].filter((id) => this.alive[id]) };
  }

  assign(ball: number, trail: number): ConstraintModel<HellGolfSolution> {
    const m = this.choose(ball, trail);
    return m.dead ? m : m.probe();
  }

  solution(): HellGolfSolution {
    const { trails, ballTrails, cols } = this.spec!;
    return {
      trails: ballTrails.map((ids) => {
        const { stops } = trails[ids.find((id) => this.alive[id])!];
        return { path: stops.map((x): [number, number] => [Math.floor(x / cols), x % cols]) };
      }),
    };
  }

  // -- propagation ------------------------------------------------------------

  private toDead(): HellGolfModel {
    return new HellGolfModel(this.spec, this.alive, this.count, true);
  }

  private copy(): HellGolfModel {
    return new HellGolfModel(this.spec, Uint8Array.from(this.alive), Int32Array.from(this.count), false);
  }

  private kill(id: number): void {
    this.alive[id] = 0;
    this.count[this.spec!.trails[id].ball]--;
  }

  /** The ball takes `trail`: its other trails go. */
  private choose(ball: number, trail: number): HellGolfModel {
    if (!this.alive[trail]) return this.toDead();
    const m = this.copy();
    for (const id of this.spec!.ballTrails[ball]) if (id !== trail && m.alive[id]) m.kill(id);
    return m.propagate();
  }

  private without(trail: number): HellGolfModel {
    const m = this.copy();
    m.kill(trail);
    return m.propagate();
  }

  /** Both rules over the whole board until nothing changes, mutating this model. */
  private propagate(): HellGolfModel {
    const { ballCount, goals } = this.spec!;
    const live = () => this.count.reduce((a, b) => a + b, 0);
    for (let before = -1, now = live(); now !== before; ) {
      before = now;
      for (let b = 0; b < ballCount; b++) if (!this.applyBall(b)) return this.toDead();
      for (const g of goals) if (!this.applyGoal(g)) return this.toDead();
      now = live();
    }
    return this;
  }

  private applyBall(b: number): boolean {
    const { trails, ballTrails, cellTrails } = this.spec!;
    if (this.count[b] === 0) return false;
    const mine = ballTrails[b].filter((id) => this.alive[id]);
    // Cells on every live trail: a trail never repeats a cell, so count visits.
    const visits = new Map<number, number>();
    for (const id of mine) for (const x of trails[id].cells) visits.set(x, (visits.get(x) ?? 0) + 1);
    for (const [x, n] of visits) {
      if (n !== mine.length) continue;
      for (const id of cellTrails[x]) if (this.alive[id] && trails[id].ball !== b) this.kill(id);
    }
    return true;
  }

  private applyGoal(g: number): boolean {
    const { trails, ballTrails, cellTrails } = this.spec!;
    let only = -1;
    for (const id of cellTrails[g]) {
      if (!this.alive[id]) continue;
      if (only >= 0 && only !== trails[id].ball) return true;
      only = trails[id].ball;
    }
    if (only < 0) return false;
    for (const id of ballTrails[only]) {
      if (this.alive[id] && trails[id].stops[trails[id].stops.length - 1] !== g) this.kill(id);
    }
    return true;
  }

  /** Failed-literal probing over every live trail of an undecided ball, to a fixpoint. */
  private probe(budget?: SearchBudget): HellGolfModel {
    let m: HellGolfModel = this;
    for (let changed = true; changed && !m.dead; ) {
      changed = false;
      for (let b = 0; b < m.count.length && !m.dead; b++) {
        for (const id of m.spec!.ballTrails[b]) {
          if (m.dead || m.count[b] <= 1) break;
          if (!m.alive[id]) continue;
          if (budget?.deadline !== undefined && Date.now() >= budget.deadline) throw new SearchBudgetExceeded(0);
          if (m.choose(b, id).dead) {
            m = m.without(id);
            changed = true;
          }
        }
      }
    }
    return m;
  }
}
