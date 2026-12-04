import { Branch, ConstraintModel } from "../../types";

/**
 * Canonical Choco Banana representation, mirroring the frontend `ChocoBananaCanon`:
 * rows x cols, 0 an empty cell, N > 0 the size of the (shaded or unshaded) group the
 * cell belongs to.
 */
export interface ChocoBananaCanon {
  cells: number[][];
}

const UNDECIDED = -1;
const WHITE = 0;
const SHADED = 1;

interface Spec {
  rows: number;
  cols: number;
  cellCount: number;
  clue: Int32Array;
  neighbours: number[][];
}

function buildSpec(canon: ChocoBananaCanon): Spec {
  const cells = canon.cells ?? [];
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const cellCount = rows * cols;
  const clue = new Int32Array(cellCount);
  const neighbours: number[][] = Array.from({ length: cellCount }, () => []);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = r * cols + c;
      clue[x] = Math.max(0, Math.floor(Number(cells[r]?.[c]) || 0));
      if (c + 1 < cols) {
        neighbours[x].push(x + 1);
        neighbours[x + 1].push(x);
      }
      if (r + 1 < rows) {
        neighbours[x].push(x + cols);
        neighbours[x + cols].push(x);
      }
    }
  }
  return { rows, cols, cellCount, clue, neighbours };
}

/** A connected group of decided cells of one colour. */
interface Group {
  colour: number;
  cells: number[];
  /** The group's clue value, 0 when it holds none. */
  clue: number;
  /** Undecided cells next to the group. */
  frontier: number[];
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}

/** Thrown inside propagation when a rule is broken; caught by `propagate`. */
class Contradiction extends Error {}

/**
 * Native CSP solver for Choco Banana (puzzle type 16). One variable per cell, shaded or
 * white. Propagated to a fixpoint on every assignment:
 *
 *  - Rectangle rule, locally: shaded groups are all rectangles exactly when no 2x2 window
 *    holds three shaded cells, so a window with three shaded cells shades its fourth, and
 *    one with two shaded and one white whitens its fourth.
 *  - Clue sizes: groups of decided cells with two different clues, or more cells than their
 *    clue, are dead; a group at its clue size closes (its undecided neighbours take the
 *    other colour); a group that cannot reach its size through undecided / same-colour
 *    cells is dead. An undecided cell that would merge groups past a clue, or join two
 *    clues, takes the other colour.
 *  - Shaded clues: the group must grow into a rectangle of area N that holds no white cell
 *    and touches no other shaded cell. Cells common to every such rectangle are shaded,
 *    neighbours in none are white; a clue cell with no such rectangle is white.
 *  - Unshaded groups: a white clue of 1 or 2 is always a rectangle, so those clues are
 *    shaded; a closed white group that is a rectangle is dead.
 *
 * On a full board every group is closed, so these checks are exact and `isSolved` only
 * needs every cell decided. Construction ends with failed-literal probing over every cell.
 */
export class ChocoBananaModel implements ConstraintModel<number[][]> {
  private constructor(
    private readonly spec: Spec,
    private readonly state: Int8Array,
    private readonly dead: boolean,
  ) {}

  static fromCanon(canon: ChocoBananaCanon): ChocoBananaModel {
    const spec = buildSpec(canon);
    const model = new ChocoBananaModel(spec, new Int8Array(spec.cellCount).fill(UNDECIDED), false);
    if (spec.cellCount === 0) return model.toDead();
    return model.propagate().probe();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    if (this.dead) return false;
    for (let x = 0; x < this.spec.cellCount; x++) if (this.state[x] === UNDECIDED) return false;
    return true;
  }

  selectBranch(): Branch | null {
    // The undecided cell with the most decided neighbours (clue cells break ties).
    const { spec, state } = this;
    let best = -1;
    let bestScore = -1;
    for (let x = 0; x < spec.cellCount; x++) {
      if (state[x] !== UNDECIDED) continue;
      let score = spec.clue[x] > 0 ? 1 : 0;
      for (const y of spec.neighbours[x]) if (state[y] !== UNDECIDED) score += 2;
      if (score > bestScore) {
        bestScore = score;
        best = x;
      }
    }
    return best < 0 ? null : { id: best, candidates: [SHADED, WHITE] };
  }

  assign(id: number, value: number): ConstraintModel<number[][]> {
    return this.assignRaw(id, value);
  }

  private assignRaw(x: number, value: number): ChocoBananaModel {
    if (this.state[x] !== UNDECIDED) return this.state[x] === value ? this : this.toDead();
    const state = Int8Array.from(this.state);
    state[x] = value;
    return new ChocoBananaModel(this.spec, state, false).propagate();
  }

  solution(): number[][] {
    const { rows, cols } = this.spec;
    return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (this.state[r * cols + c] === SHADED ? 1 : 0)));
  }

  /** Failed-literal probing over every cell, to a fixpoint. */
  private probe(): ChocoBananaModel {
    let m: ChocoBananaModel = this;
    for (let changed = true; changed && !m.dead; ) {
      changed = false;
      for (let x = 0; x < m.spec.cellCount && !m.dead; x++) {
        if (m.state[x] !== UNDECIDED) continue;
        const shaded = m.assignRaw(x, SHADED);
        if (shaded.dead) {
          m = m.assignRaw(x, WHITE);
          changed = true;
          continue;
        }
        const white = m.assignRaw(x, WHITE);
        if (white.dead) {
          m = shaded;
          changed = true;
        }
      }
    }
    return m;
  }

  private toDead(): ChocoBananaModel {
    return new ChocoBananaModel(this.spec, this.state, true);
  }

  /** Run every rule to a fixpoint, mutating `this.state` (the caller copied it). */
  private propagate(): ChocoBananaModel {
    try {
      while (this.windows() || this.groups()) {
        // Each pass that decided a cell runs the rules again.
      }
      return this;
    } catch (e) {
      if (e instanceof Contradiction) return this.toDead();
      throw e;
    }
  }

  private set(x: number, v: number): boolean {
    const s = this.state[x];
    if (s === v) return false;
    if (s !== UNDECIDED) throw new Contradiction();
    this.state[x] = v;
    return true;
  }

  /** The 2x2 rule over every window. Returns whether a cell was decided. */
  private windows(): boolean {
    const { rows, cols } = this.spec;
    const state = this.state;
    let changed = false;
    for (let r = 0; r + 1 < rows; r++) {
      for (let c = 0; c + 1 < cols; c++) {
        const w = [r * cols + c, r * cols + c + 1, (r + 1) * cols + c, (r + 1) * cols + c + 1];
        let shaded = 0;
        let white = 0;
        let open = -1;
        for (const x of w) {
          if (state[x] === SHADED) shaded++;
          else if (state[x] === WHITE) white++;
          else open = x;
        }
        if (shaded === 3 && white === 1) throw new Contradiction();
        if (shaded === 3 && open >= 0) changed = this.set(open, SHADED) || changed;
        else if (shaded === 2 && white === 1 && open >= 0) changed = this.set(open, WHITE) || changed;
      }
    }
    return changed;
  }

  /** The group rules. Returns whether a cell was decided. */
  private groups(): boolean {
    const { spec, state } = this;
    const { cols, cellCount, clue, neighbours } = spec;
    const groupOf = new Int32Array(cellCount).fill(-1);
    const groups: Group[] = [];
    for (let s = 0; s < cellCount; s++) {
      if (state[s] === UNDECIDED || groupOf[s] >= 0) continue;
      const colour = state[s];
      const g: Group = { colour, cells: [], clue: 0, frontier: [], r0: Infinity, r1: -1, c0: Infinity, c1: -1 };
      const id = groups.length;
      groupOf[s] = id;
      const stack = [s];
      const seen = new Set<number>();
      while (stack.length) {
        const x = stack.pop()!;
        g.cells.push(x);
        if (clue[x] > 0) {
          if (g.clue > 0 && g.clue !== clue[x]) throw new Contradiction();
          g.clue = clue[x];
        }
        const r = Math.floor(x / cols);
        const c = x % cols;
        g.r0 = Math.min(g.r0, r);
        g.r1 = Math.max(g.r1, r);
        g.c0 = Math.min(g.c0, c);
        g.c1 = Math.max(g.c1, c);
        for (const y of neighbours[x]) {
          if (state[y] === colour && groupOf[y] < 0) {
            groupOf[y] = id;
            stack.push(y);
          } else if (state[y] === UNDECIDED && !seen.has(y)) {
            seen.add(y);
            g.frontier.push(y);
          }
        }
      }
      groups.push(g);
    }

    // A decided cell makes the groups stale, so each change ends the pass and the next
    // pass rebuilds them.
    let changed = false;
    for (const g of groups) {
      const size = g.cells.length;
      if (g.clue > 0 && size > g.clue) throw new Contradiction();
      if (g.frontier.length === 0) {
        if (g.clue > 0 && size !== g.clue) throw new Contradiction();
        if (g.colour === WHITE && size === (g.r1 - g.r0 + 1) * (g.c1 - g.c0 + 1)) throw new Contradiction();
        continue;
      }
      if (g.clue > 0 && size === g.clue) {
        for (const y of g.frontier) changed = this.set(y, 1 - g.colour) || changed;
        if (changed) return true;
        continue;
      }
      if (g.clue > 0 && this.reach(g.cells, g.colour, g.clue, groupOf, groups) < g.clue) throw new Contradiction();
      if (g.colour === SHADED && g.clue > 0) {
        const fits = this.rectangles(g.r0, g.r1, g.c0, g.c1, g.clue);
        if (fits.length === 0) throw new Contradiction();
        if (this.applyRectangles(fits, g.frontier)) return true;
      }
    }

    // Undecided cells: which colours can each still take?
    for (let x = 0; x < cellCount; x++) {
      if (state[x] !== UNDECIDED) continue;
      const shadedOk = this.canTake(x, SHADED, groupOf, groups);
      const whiteOk = this.canTake(x, WHITE, groupOf, groups);
      if (!shadedOk && !whiteOk) throw new Contradiction();
      if (!shadedOk || !whiteOk) return this.set(x, shadedOk ? SHADED : WHITE);
    }
    return false;
  }

  /** Could undecided cell `x` take `colour` without breaking a clue right away? */
  private canTake(x: number, colour: number, groupOf: Int32Array, groups: Group[]): boolean {
    const { clue, neighbours, cols } = this.spec;
    let want = clue[x];
    let size = 1;
    const joined = new Set<number>();
    for (const y of neighbours[x]) {
      if (this.state[y] !== colour) continue;
      const id = groupOf[y];
      if (joined.has(id)) continue;
      joined.add(id);
      const g = groups[id];
      size += g.cells.length;
      if (g.clue > 0) {
        if (want > 0 && want !== g.clue) return false;
        want = g.clue;
      }
    }
    if (want > 0 && size > want) return false;
    if (clue[x] === 0) return true;
    // x is a clue cell: its own group must be able to reach the clue size and shape.
    if (colour === WHITE && want <= 2) return false;
    if (joined.size === 0) {
      if (this.reach([x], colour, want, groupOf, groups) < want) return false;
      if (colour === SHADED) {
        const r = Math.floor(x / cols);
        const c = x % cols;
        if (this.rectangles(r, r, c, c, want).length === 0) return false;
      }
    }
    return true;
  }

  /**
   * How many cells a `colour` group grown from `start` could hold (capped at `want`):
   * flood through undecided and same-colour cells, skipping cells that would join a
   * group with a different clue.
   */
  private reach(start: number[], colour: number, want: number, groupOf: Int32Array, groups: Group[]): number {
    const { neighbours } = this.spec;
    const state = this.state;
    const blocked = (y: number): boolean => {
      if (this.spec.clue[y] > 0 && this.spec.clue[y] !== want) return true;
      if (state[y] === colour) {
        const c = groups[groupOf[y]].clue;
        return c > 0 && c !== want;
      }
      for (const z of neighbours[y]) {
        if (state[z] !== colour) continue;
        const c = groups[groupOf[z]].clue;
        if (c > 0 && c !== want) return true;
      }
      return false;
    };
    const seen = new Set<number>(start);
    const stack = [...start];
    while (stack.length && seen.size < want) {
      const x = stack.pop()!;
      for (const y of neighbours[x]) {
        if (seen.has(y) || (state[y] !== UNDECIDED && state[y] !== colour)) continue;
        if (blocked(y)) continue;
        seen.add(y);
        stack.push(y);
      }
    }
    return seen.size;
  }

  /**
   * Every rectangle of area `area` covering rows r0..r1 and columns c0..c1 that a shaded
   * group of that clue could fill: no white cell or other clue inside, no shaded cell on
   * its outside edge. Each is [top, bottom, left, right].
   */
  private rectangles(r0: number, r1: number, c0: number, c1: number, area: number): [number, number, number, number][] {
    const { rows, cols, clue } = this.spec;
    const state = this.state;
    const out: [number, number, number, number][] = [];
    for (let h = r1 - r0 + 1; h <= Math.min(area, rows); h++) {
      if (area % h) continue;
      const w = area / h;
      if (w < c1 - c0 + 1 || w > cols) continue;
      for (let top = Math.max(0, r1 - h + 1); top <= r0 && top + h <= rows; top++) {
        for (let left = Math.max(0, c1 - w + 1); left <= c0 && left + w <= cols; left++) {
          if (this.fits(top, top + h - 1, left, left + w - 1, area, clue, state)) out.push([top, top + h - 1, left, left + w - 1]);
        }
      }
    }
    return out;
  }

  private fits(top: number, bottom: number, left: number, right: number, area: number, clue: Int32Array, state: Int8Array): boolean {
    const { rows, cols } = this.spec;
    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        const x = r * cols + c;
        if (state[x] === WHITE || (clue[x] > 0 && clue[x] !== area)) return false;
      }
    }
    for (let c = left; c <= right; c++) {
      if (top > 0 && state[(top - 1) * cols + c] === SHADED) return false;
      if (bottom + 1 < rows && state[(bottom + 1) * cols + c] === SHADED) return false;
    }
    for (let r = top; r <= bottom; r++) {
      if (left > 0 && state[r * cols + left - 1] === SHADED) return false;
      if (right + 1 < cols && state[r * cols + right + 1] === SHADED) return false;
    }
    return true;
  }

  /** Shade cells inside every fitting rectangle; whiten frontier cells inside none. */
  private applyRectangles(fits: [number, number, number, number][], frontier: number[]): boolean {
    const { cols } = this.spec;
    let [t, b, l, r] = fits[0];
    for (const [top, bottom, left, right] of fits) {
      t = Math.max(t, top);
      b = Math.min(b, bottom);
      l = Math.max(l, left);
      r = Math.min(r, right);
    }
    let changed = false;
    for (let row = t; row <= b; row++) for (let c = l; c <= r; c++) changed = this.set(row * cols + c, SHADED) || changed;
    for (const y of frontier) {
      const row = Math.floor(y / cols);
      const c = y % cols;
      if (!fits.some(([top, bottom, left, right]) => row >= top && row <= bottom && c >= left && c <= right)) {
        changed = this.set(y, WHITE) || changed;
      }
    }
    return changed;
  }
}
