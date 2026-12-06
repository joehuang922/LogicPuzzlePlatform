import { Branch, ConstraintModel } from "../../types";
import { Geometry } from "./units";
import { propagateSingles } from "./techniques";

/** Bits 1..n set (bit v = digit v). */
const fullMask = (n: number) => 2 ** (n + 1) - 2;
const isSingle = (mask: number) => mask !== 0 && (mask & (mask - 1)) === 0;
const onlyValue = (mask: number) => 31 - Math.clz32(mask);

function valuesOf(mask: number): number[] {
  const out: number[] = [];
  for (let m = mask; m !== 0; m &= m - 1) out.push(31 - Math.clz32(m & -m));
  return out;
}

/**
 * Gate model for an N x N sudoku-family board (N = the geometry's digit count) on any
 * unit geometry (unequal sudoku's signs and optional boxes, zigzag sudoku's rooms): bitmask domains closed under the hint ladder's propagation
 * (naked and hidden singles, and bounds across every sign), so units and signs prune
 * together. Immutable: `assign` copies the domains.
 */
export class UnitModel implements ConstraintModel {
  private constructor(
    private readonly geo: Geometry,
    private readonly domains: number[],
    private readonly dead: boolean
  ) {}

  static fromGeometry(geo: Geometry, hints: number[][]): UnitModel {
    const n = geo.digits;
    const domains = new Array<number>(geo.size).fill(fullMask(n));
    let alive = true;
    for (let id = 0; id < geo.size; id++) {
      const v = hints[Math.floor(id / n)]?.[id % n] ?? 0;
      if (v < 0 || v > n) alive = false;
      else if (v !== 0) domains[id] = 1 << v;
    }
    alive = alive && propagateSingles(geo, domains, domains.map((_, id) => id));
    return new UnitModel(geo, domains, !alive);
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
    if (!(next[id] & b)) return new UnitModel(this.geo, next, true);
    next[id] = b;
    return new UnitModel(this.geo, next, !propagateSingles(this.geo, next, [id]));
  }

  solution(): number[][] {
    const n = this.geo.digits;
    return Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) => {
        const mask = this.domains[r * n + c];
        return isSingle(mask) ? onlyValue(mask) : 0;
      })
    );
  }
}
