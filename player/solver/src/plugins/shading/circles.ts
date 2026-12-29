import { Cnf } from "../../sat/classify";

/** A circle on an edge or a corner; cell (r, c) has its centre at (2r + 1, 2c + 1). */
export interface MajorityCircle {
  dr: number;
  dc: number;
  /** 0 white: most of its cells are unshaded; 1 black: shaded; 2 gray: as many of each. */
  color: number;
}

/** The 2 or 4 cells a circle touches; null off the grid or at a cell's centre (the API refuses those). */
export function touchedCells({ dr, dc }: MajorityCircle, height: number, width: number): number[] | null {
  if (dr < 1 || dc < 1 || dr >= 2 * height || dc >= 2 * width || (dr % 2 === 1 && dc % 2 === 1)) return null;
  const sides = (d: number) => (d % 2 === 1 ? [(d - 1) / 2] : [d / 2 - 1, d / 2]);
  return sides(dr).flatMap((r) => sides(dc).map((c) => r * width + c));
}

/** The circles' clauses, for a literal per cell that says it is shaded. */
export function circleClauses(cnf: Cnf, circles: MajorityCircle[], shaded: number[], height: number, width: number): void {
  for (const circle of circles) {
    const cells = touchedCells(circle, height, width);
    if (!cells) return cnf.clause();
    const lits = cells.map((x) => shaded[x]);
    const half = cells.length / 2;
    if (circle.color !== 0) cnf.atLeast(circle.color === 1 ? half + 1 : half, lits);
    if (circle.color !== 1) cnf.atMost(circle.color === 0 ? half - 1 : half, lits);
  }
}
