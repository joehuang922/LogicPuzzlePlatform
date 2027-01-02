import { SearchBudget, Verdict } from "../../drivers";
import { Cnf, Found, classifySat, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { DIRS, LoopSolution, segmentsOf, toEdges } from "../loop/segments";

interface Opening {
  side: "top" | "right" | "bottom" | "left";
  index: number;
}

/** Canonical Icebarn (schemas/canon/icebarn.json). */
export interface IcebarnCanon {
  /** 0 = white, 1 = ice. */
  cells: number[][];
  /** Across the line right of (h) or below (v) a cell: 0 none, 1 right / down, 2 left / up. */
  arrows: { h: number[][]; v: number[][] };
  in: Opening;
  out: Opening;
}

/**
 * The line never turns on ice, so what it chooses is where to go from each white cell: a "run"
 * is a straight way over nothing but ice, from one white cell, or the border at IN or OUT, to
 * the next. Runs over the same ice don't get in each other's way.
 */
interface Run {
  ends: [number, number];
  /** Its direction from the first end to the second. */
  d: number;
  /** The cells and segments it passes over, from the first end to the second. */
  ice: number[];
  segments: number[];
}

/** The border side met going up, right, down and left. */
const SIDES = ["top", "right", "bottom", "left"];
const [RIGHT, DOWN] = [1, 2];

/** The runs between nodes: white cells by id, then IN and OUT. */
function runsOf({ cells, in: entry, out }: IcebarnCanon): { runs: Run[]; nodes: number; board: ReturnType<typeof segmentsOf> } {
  const [rows, cols] = [cells.length, cells[0].length];
  const board = segmentsOf(rows, cols);
  const ice = cells.flat().map((x) => x === 1);
  const [IN, OUT] = [ice.length, ice.length + 1];
  /** The node outside the border next to cell x, or null when the line can't pass there. */
  const outside = (x: number, d: number): number | null => {
    const index = d % 2 === 0 ? x % cols : Math.floor(x / cols);
    const at = (o: Opening) => o.side === SIDES[d] && o.index === index;
    return at(entry) ? IN : at(out) ? OUT : null;
  };
  /** Straight on from `from`, whose next cell is x, in direction d; null when it hits the border. */
  const slide = (from: number, x: number, d: number, segments: number[]): Run | null => {
    const passed: number[] = [];
    while (ice[x]) {
      passed.push(x);
      const s: number | undefined = board.rays[x][d][0];
      if (s === undefined) {
        const node = outside(x, d);
        return node === null ? null : { ends: [from, node], d, ice: passed, segments };
      }
      segments.push(s);
      x = other(board.segments[s], x);
    }
    return { ends: [from, x], d, ice: passed, segments };
  };
  const found: (Run | null)[] = [];
  ice.forEach((isIce, x) =>
    DIRS.forEach((d) => {
      const s: number | undefined = board.rays[x][d][0];
      const node = s === undefined ? outside(x, d) : null;
      if (node !== null) found.push(slide(node, x, (d + 2) % 4, []));
      if (!isIce && s !== undefined) found.push(slide(x, other(board.segments[s], x), d, [s]));
    }),
  );
  // No two runs have the same ends, and each was found from both of them.
  const byEnds = new Map<string, Run>();
  for (const run of found) if (run) byEnds.set([...run.ends].sort((a, b) => a - b).join(), run);
  return { runs: [...byEnds.values()], nodes: ice.length + 2, board };
}

const other = ([a, b]: [number, number], x: number) => (x === a ? b : a);

/**
 * Two variables per run, one for each way along it. The line leaves IN and comes to OUT; a white
 * cell is left as often as it is come to, at most once. An arrow is on one run and picks its way,
 * and every ice area has a run over it.
 *
 * Closed loops beside the line are dealt with as they turn up. One without an arrow, over no ice
 * that the line misses, is just dropped. For any other, whenever one of its cells is used, the
 * line must come to its cells from elsewhere and leave them again.
 */
export function classifyIcebarn(
  canon: IcebarnCanon,
  budget?: SearchBudget,
  options?: SatOptions,
): { verdict: Verdict; solution: LoopSolution | null } {
  const { cells, arrows } = canon;
  const cols = cells[0].length;
  return classifySat((cnf: Cnf) => {
    const { runs, nodes, board } = runsOf(canon);
    const [IN, OUT] = [nodes - 2, nodes - 1];
    const ways = runs.flatMap(({ ends: [a, b] }, run) => [
      { run, from: a, to: b, on: cnf.fresh() },
      { run, from: b, to: a, on: cnf.fresh() },
    ]);
    const leaving: number[][] = Array.from({ length: nodes }, () => []);
    const coming: number[][] = Array.from({ length: nodes }, () => []);
    for (const { from, to, on } of ways) {
      leaving[from].push(on);
      coming[to].push(on);
    }
    runs.forEach((_, i) => cnf.clause(ways[2 * i].on ^ 1, ways[2 * i + 1].on ^ 1));
    for (let x = 0; x < nodes; x++) {
      if (x === IN || x === OUT) {
        cnf.exactlyOne(x === IN ? leaving[x] : coming[x]);
        for (const q of x === IN ? coming[x] : leaving[x]) cnf.clause(q ^ 1);
        continue;
      }
      cnf.atMost(1, leaving[x]);
      cnf.atMost(1, coming[x]);
      for (const q of leaving[x]) cnf.clause(q ^ 1, ...coming[x]);
      for (const q of coming[x]) cnf.clause(q ^ 1, ...leaving[x]);
    }

    /** The runs with an arrow on them. */
    const fixed = new Set<number>();
    const runOver = new Map(runs.flatMap((run, i) => run.segments.map((s): [number, number] => [s, i])));
    board.segments.forEach(([a, b], s) => {
      const arrow = (b === a + 1 && cols > 1 ? arrows.h : arrows.v)[Math.floor(a / cols)][a % cols];
      if (arrow === 0) return;
      const i = runOver.get(s);
      if (i === undefined) return cnf.clause();
      fixed.add(i);
      const forward = runs[i].d === RIGHT || runs[i].d === DOWN;
      cnf.clause(ways[forward === (arrow === 1) ? 2 * i : 2 * i + 1].on);
    });

    const ice = cells.flat().flatMap((x, id) => (x === 1 ? [id] : []));
    const iced = new Set(ice);
    const near = (x: number) =>
      DIRS.flatMap((d) => board.rays[x][d].slice(0, 1).map((s) => other(board.segments[s], x))).filter((y) => iced.has(y));
    const areas = groupsOf(ice, near);
    const areaOf = new Map(areas.flatMap((area, i) => area.map((x): [number, number] => [x, i])));
    const areasUnder = runs.map((run) => [...new Set(run.ice.map((x) => areaOf.get(x)!))]);
    areas.forEach((_, i) => cnf.clause(...ways.filter(({ run }) => areasUnder[run].includes(i)).map(({ on }) => on)));

    return (): Found<LoopSolution> | null => {
      const next = new Map(ways.filter((way) => cnf.on(way.on)).map((way) => [way.from, way]));
      /** The ways from `start` until the line ends or comes round; they are taken out of `next`. */
      const follow = (start: number) => {
        const taken: typeof ways = [];
        for (let way = next.get(start); way; way = next.get(way.to)) {
          next.delete(way.from);
          taken.push(way);
        }
        return taken;
      };
      const line = follow(IN);
      const visited = new Set(line.flatMap(({ run }) => areasUnder[run]));
      let whole = true;
      for (const start of [...next.keys()]) {
        const loop = follow(start);
        if (loop.every(({ run }) => !fixed.has(run) && areasUnder[run].every((i) => visited.has(i)))) continue;
        whole = false;
        const held = new Set(loop.map(({ from }) => from));
        const out = ways.filter(({ from, to }) => held.has(from) && !held.has(to)).map(({ on }) => on);
        const back = ways.filter(({ from, to }) => !held.has(from) && held.has(to)).map(({ on }) => on);
        for (const x of held) {
          for (const q of leaving[x]) {
            cnf.clause(q ^ 1, ...out);
            cnf.clause(q ^ 1, ...back);
          }
        }
      }
      if (!whole) return null;
      const drawn = new Set(line.flatMap(({ run }) => runs[run].segments));
      // No other answer has all of this line: it runs from IN to OUT already.
      return { solution: toEdges(board, (s) => drawn.has(s)), key: line.map(({ on }) => on) };
    };
  }, budget, options);
}
