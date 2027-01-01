import { SearchBudget } from "../../drivers";
import { asFound, classifySat, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { toRows } from "../shading/rooms";

/** Canonical Ore Dango: 1 a circle, 0 an empty point; -1 no number; links [r1, c1, r2, c2], bending where two meet on an empty point. */
export interface OreDangoCanon {
  circles: number[][];
  clues: number[][];
  links: number[][];
}

/** The skewers, each as its circles in order. */
export function skewersOf({ circles, links }: OreDangoCanon): number[][] {
  const cols = circles[0].length;
  const near: number[][] = circles.flat().map(() => []);
  for (const [r, c, y, x] of links) {
    near[r * cols + c].push(y * cols + x);
    near[y * cols + x].push(r * cols + c);
  }
  const circle = circles.flat();
  const points = circle.flatMap((v, x) => (v || near[x].length > 0 ? [x] : []));
  // Starting from the ends, a group comes out in order.
  const ends = points.filter((x) => near[x].length < 2);
  return groupsOf([...ends, ...points.filter((x) => near[x].length > 1)], (x) => near[x])
    .map((group) => group.filter((x) => circle[x]));
}

/** A variable per circle; every rule is a count along a line. */
export function classifyOreDango(canon: OreDangoCanon, budget?: SearchBudget, options?: SatOptions) {
  const cols = canon.circles[0].length;
  const points = canon.circles.flat().flatMap((v, x) => (v ? [x] : []));
  const clues = canon.clues.flat();
  return classifySat<{ states: number[][] }>((cnf) => {
    const black = canon.circles.flat().map(cnf.fresh);
    const skewers = skewersOf(canon);
    for (const skewer of skewers) {
      for (const x of skewer) if (clues[x] >= 0) cnf.exactly(clues[x], skewer.map((y) => black[y]));
    }
    const lines = [
      ...skewers,
      ...canon.circles.map((_, r) => points.filter((x) => Math.floor(x / cols) === r)),
      ...canon.circles[0].map((_, c) => points.filter((x) => x % cols === c)),
    ];
    for (const line of lines) {
      for (let i = 2; i < line.length; i++) {
        const three = line.slice(i - 2, i + 1).map((x) => black[x]);
        cnf.clause(...three);
        cnf.clause(...three.map((q) => q ^ 1));
      }
    }
    return () => {
      const on = new Set(points.filter((x) => cnf.on(black[x])));
      return { solution: { states: toRows(black.map((_, x) => Number(on.has(x))), cols) }, key: asFound(cnf, points.map((x) => black[x])) };
    };
  }, budget, options);
}
