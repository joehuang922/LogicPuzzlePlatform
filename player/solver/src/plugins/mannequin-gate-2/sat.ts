import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Mannequin Gate 2: every line is a path of [row, col] cells, 8-way steps. */
export interface MannequinGate2Canon {
  rows: number;
  cols: number;
  lines: number[][][];
}

/** Do two lines share a cell, or cross at the corner where four cells meet? */
function cross(a: number[][], b: number[][]): boolean {
  if (a.some(([r, c]) => b.some(([y, x]) => r === y && c === x))) return true;
  // The middles of two steps coincide only when both are diagonal and cross.
  const middles = (line: number[][]) => line.slice(1).map(([r, c], i) => `${r + line[i][0]},${c + line[i][1]}`);
  const other = new Set(middles(b));
  return middles(a).some((m) => other.has(m));
}

/**
 * A variable per cell, and per line and gate size: two shaded cells k steps apart on a line
 * make its gate k. Lines that cross have no gate in common. That the unshaded cells hang
 * together is enforced lazily.
 */
export function classifyMannequinGate2({ rows, cols, lines }: MannequinGate2Canon, budget?: SearchBudget, options?: SatOptions) {
  return classifySat((cnf) => {
    const near = neighbours(rows, cols);
    const shaded = near.map(cnf.fresh);
    const white = shaded.map((q) => q ^ 1);
    cnf.clause(...white);
    if (lines.length === 0) cnf.clause();
    const gates = lines.map((line) => {
      const on = line.map(([r, c]) => shaded[r * cols + c]);
      const gate = on.map(cnf.fresh);
      cnf.exactly(2, on);
      on.forEach((q, i) => on.slice(0, i).forEach((p, j) => cnf.clause(q ^ 1, p ^ 1, gate[i - j])));
      return gate;
    });
    lines.forEach((a, i) =>
      lines.slice(0, i).forEach((b, j) => {
        if (!cross(a, b)) return;
        gates[i].forEach((q, k) => k > 0 && k < gates[j].length && cnf.clause(q ^ 1, gates[j][k] ^ 1));
      }),
    );
    return () => {
      if (!joined(cnf, white, near)) return null;
      return { solution: { shaded: toRows(shaded.map((q) => Number(cnf.on(q))), cols) }, key: asFound(cnf, shaded) };
    };
  }, budget, options);
}
