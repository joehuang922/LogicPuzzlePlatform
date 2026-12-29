import { SearchBudget } from "../../drivers";
import { asFound, classifySat, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { LoopSolution, segmentsOf, toEdges } from "../loop/segments";

/** Canonical Melon Pie: circles (0 white, 1 black, 2 gray) on the points around the cells. */
export interface MelonPieCanon {
  width: number;
  height: number;
  circles: { r: number; c: number; color: number }[];
}

/**
 * A variable per segment, and three for its colour. A line keeps its colour through bends
 * and straight over crossings, so circles joined by one have the same. Rings without a
 * circle and lines that fall apart are cut out lazily.
 */
export function classifyMelonPie({ width, height, circles }: MelonPieCanon, budget?: SearchBudget, options?: SatOptions) {
  const board = segmentsOf(height + 1, width + 1);
  const { segments, rays } = board;
  const circle = new Map(circles.map(({ r, c, color }) => [r * (width + 1) + c, color]));
  return classifySat<LoopSolution>((cnf) => {
    const line = segments.map(cnf.fresh);
    const color = segments.map(() => [0, 1, 2].map(cnf.fresh));
    const same = (s: number, t: number, ...unless: number[]) =>
      color[s].forEach((q, i) => {
        cnf.clause(q ^ 1, color[t][i], ...unless);
        cnf.clause(q, color[t][i] ^ 1, ...unless);
      });
    color.forEach((c) => cnf.exactlyOne(c));
    if (circles.length === 0) cnf.clause();
    /** Point -> the segments up, right, down, left of it; undefined off the board. */
    const at = rays.map((byWay) => byWay.map((ray): number | undefined => ray[0]));
    at.forEach((ways, x) => {
      const here = ways.filter((s) => s !== undefined);
      const lits = here.map((s) => line[s]);
      const kind = circle.get(x);
      if (kind !== undefined) {
        cnf.exactlyOne(lits);
        for (const s of here) cnf.clause(line[s] ^ 1, color[s][kind]);
        return;
      }
      // Never an odd number of them.
      for (let odd = 0; odd < 1 << lits.length; odd++) {
        const picked = lits.filter((_, i) => odd & (1 << i)).length;
        if (picked % 2 === 1) cnf.clause(...lits.map((q, i) => (odd & (1 << i) ? q ^ 1 : q)));
      }
      ways.forEach((s, d) =>
        ways.slice(0, d).forEach((t, e) => {
          if (s === undefined || t === undefined) return;
          const others = ways.filter((o, i) => i !== d && i !== e && o !== undefined).map((o) => line[o!]);
          // Straight on whatever crosses; round a bend only when nothing does.
          if (d - e === 2) same(s, t, line[s] ^ 1, line[t] ^ 1);
          else same(s, t, line[s] ^ 1, line[t] ^ 1, ...others.slice(0, 1));
        }),
      );
    });

    return () => {
      const drawn = segments.flatMap((_, s) => (cnf.on(line[s]) ? [s] : []));
      /** The segments a line goes on to from s. */
      const onward = (s: number) =>
        segments[s].flatMap((x) => {
          if (circle.has(x)) return [];
          const ways = at[x].map((t) => (t !== undefined && cnf.on(line[t]) ? t : undefined));
          const crossing = ways.every((t) => t !== undefined);
          return ways.flatMap((t, d) => (t !== undefined && t !== s && (!crossing || at[x][(d + 2) % 4] === s) ? [t] : []));
        });
      const rings = groupsOf(drawn, onward).filter((strand) => !strand.some((s) => segments[s].some((x) => circle.has(x))));
      for (const ring of rings) {
        // This ring is there while its segments are, and nothing crosses at its bends.
        const points = [...new Set(ring.flatMap((s) => segments[s]))];
        const bends = points.flatMap((x) => {
          const ways = at[x].map((s) => s !== undefined && ring.includes(s));
          if (ways.filter(Boolean).length !== 2 || ways[0] === ways[2]) return [];
          const other = at[x].find((s, d) => s !== undefined && !ways[d]);
          return other === undefined ? [] : [line[other]];
        });
        cnf.clause(...ring.map((s) => line[s] ^ 1), ...bends);
      }
      if (rings.length > 0) return null;

      const groups = groupsOf([...new Set(drawn.flatMap((s) => segments[s]))], (x) =>
        at[x].flatMap((s) => (s !== undefined && cnf.on(line[s]) ? segments[s] : [])),
      );
      if (groups.length > 1) {
        for (const group of groups) {
          const inside = new Set(group);
          cnf.clause(...line.filter((_, s) => inside.has(segments[s][0]) !== inside.has(segments[s][1])));
        }
        return null;
      }
      return { solution: toEdges(board, (s) => cnf.on(line[s])), key: asFound(cnf, line) };
    };
  }, budget, options);
}
