import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { MajorityCircle, circleClauses } from "../shading/circles";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Three-way Road: triangles are [row, col] cells. */
export interface ThreeWayRoadCanon {
  width: number;
  height: number;
  triangles: number[][];
  circles: MajorityCircle[];
}

/** A variable per cell; that the white cells hang together is enforced lazily. */
export function classifyThreeWayRoad(canon: ThreeWayRoadCanon, budget?: SearchBudget, options?: SatOptions) {
  const { width, height, triangles, circles } = canon;
  return classifySat<{ states: number[][] }>((cnf) => {
    const near = neighbours(height, width);
    const shaded = near.map(cnf.fresh);
    const white = shaded.map((q) => q ^ 1);
    const forks = new Set(triangles.map(([r, c]) => r * width + c));
    circleClauses(cnf, circles, shaded, height, width);
    cnf.clause(...white);
    near.forEach((to, x) => {
      const ways = forks.has(x) ? 3 : 2;
      if (forks.has(x)) cnf.clause(white[x]);
      cnf.atLeast(ways, to.map((y) => white[y]), shaded[x]);
      cnf.atMost(ways, to.map((y) => white[y]), shaded[x]);
      if (x % width < width - 1 && x + width < near.length) {
        cnf.clause(shaded[x], shaded[x + 1], shaded[x + width], shaded[x + width + 1]);
      }
    });
    return () => {
      if (!joined(cnf, white, near)) return null;
      return { solution: { states: toRows(shaded.map((q) => Number(cnf.on(q))), width) }, key: asFound(cnf, shaded) };
    };
  }, budget, options);
}
