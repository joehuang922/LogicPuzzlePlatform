import { Branch, ConstraintModel } from "../../types";
import { Geometry } from "../sudoku/units";
import { propagateSingles } from "../sudoku/techniques";
import { UnequalSudokuCanon, unequalGeometry } from "./board";

const N = 9;
const FULL = 0b1111111110; // bits 1..9 (bit v = digit v)
const isSingle = (mask: number) => mask !== 0 && (mask & (mask - 1)) === 0;
const onlyValue = (mask: number) => 31 - Math.clz32(mask);

function valuesOf(mask: number): number[] {
  const out: number[] = [];
  for (let m = mask; m !== 0; m &= m - 1) out.push(31 - Math.clz32(m & -m));
  return out;
}

/**
 * Gate model for unequal sudoku: bitmask domains closed under the hint ladder's
 * propagation (naked and hidden singles, and bounds across every sign), so the sudoku
 * rules and the signs prune together. Immutable: `assign` copies the domains.
 */
export class UnequalSudokuModel implements ConstraintModel {
  private constructor(
    private readonly geo: Geometry,
    private readonly domains: number[],
    private readonly dead: boolean
  ) {}

  static fromCanon(canon: UnequalSudokuCanon): UnequalSudokuModel {
    const geo = unequalGeometry(canon);
    const domains = new Array<number>(N * N).fill(FULL);
    let alive = true;
    for (let id = 0; id < N * N; id++) {
      const v = canon.hints[Math.floor(id / N)]?.[id % N] ?? 0;
      if (v < 0 || v > N) alive = false;
      else if (v !== 0) domains[id] = 1 << v;
    }
    alive = alive && propagateSingles(geo, domains, domains.map((_, id) => id));
    return new UnequalSudokuModel(geo, domains, !alive);
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    return !this.dead && this.domains.every(isSingle);
  }

  selectBranch(): Branch | null {
    // Min-remaining-values.
    let bestId = -1;
    let bestCount = Infinity;
    for (let id = 0; id < this.domains.length; id++) {
      const mask = this.domains[id];
      if (isSingle(mask)) continue;
      const count = valuesOf(mask).length;
      if (count < bestCount) {
        bestCount = count;
        bestId = id;
        if (count === 2) break;
      }
    }
    return bestId === -1 ? null : { id: bestId, candidates: valuesOf(this.domains[bestId]) };
  }

  assign(id: number, value: number): ConstraintModel {
    const next = this.domains.slice();
    const b = 1 << value;
    if (!(next[id] & b)) return new UnequalSudokuModel(this.geo, next, true);
    next[id] = b;
    return new UnequalSudokuModel(this.geo, next, !propagateSingles(this.geo, next, [id]));
  }

  solution(): number[][] {
    return Array.from({ length: N }, (_, r) =>
      Array.from({ length: N }, (_, c) => {
        const mask = this.domains[r * N + c];
        return isSingle(mask) ? onlyValue(mask) : 0;
      })
    );
  }
}
