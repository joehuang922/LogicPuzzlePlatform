import { SearchBudget } from "../../drivers";
import { classifySatInAttempts, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { DIRS, segmentsOf, toEdges } from "../loop/segments";
import { Board, back, deduce } from "./deduce";

/**
 * Canonical Slalom representation, mirroring the frontend `SlalomCanon`: `cells` is
 * rows x cols (0 empty, 1 wall), `start` the circled cell the loop passes through, and
 * each gate a run of cells: a "v" gate runs down column `line` over rows from..to (the
 * loop crosses it horizontally), an "h" gate along row `line` over columns from..to.
 * `number` is the gate's place in the crossing order, or null when its order is free.
 */
export interface SlalomCanon {
  cells: number[][];
  start: { row: number; col: number };
  gateCount: number;
  gates: { orientation: "h" | "v"; line: number; from: number; to: number; number: number | null }[];
}

/** The loop between cell centres (h: rows x (cols-1), v: (rows-1) x cols), 1 = on it. */
export type SlalomTrail = { h: number[][]; v: number[][] };

/** Null when the canon contradicts itself, so that nothing solves it. */
function readBoard({ cells, start, gateCount, gates: list }: SlalomCanon): Board | null {
  const cols = cells[0]?.length ?? 0;
  if (list.length === 0 || list.length !== gateCount || cells[start.row]?.[start.col] !== 0) return null;
  const places = list.flatMap(({ number }) => number || []);
  if (new Set(places).size < places.length || places.some((p) => p > list.length)) return null;

  const gateOf = cells.flat().map(() => -1);
  /** Cell -> may a segment leave it up or down [0], left or right [1]? Not in a wall, nor along a gate. */
  const open = cells.flat().map((v) => [v !== 1, v !== 1]);
  const gates = list.map(({ orientation, line, from, to, number }, g) => {
    const inside: number[] = [];
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
      const [r, c] = orientation === "v" ? [i, line] : [line, i];
      if (cells[r]?.[c] === undefined) continue;
      const x = r * cols + c;
      inside.push(x);
      gateOf[x] = g;
      open[x][orientation === "v" ? 0 : 1] = false;
    }
    return { cells: inside, place: number ?? 0 };
  });
  const step = [-cols, 1, cols, -1];
  const to = segmentsOf(cells.length, cols).rays.map((byDir, x) =>
    DIRS.map((d) => (byDir[d].length > 0 && open[x][d % 2] && open[x + step[d]][d % 2] ? x + step[d] : -1)),
  );
  return { start: start.row * cols + start.col, gates, gateOf, to };
}

/**
 * Cell -> the cell whose count it shares, so that one set of variables does for both: the
 * cells of a gate (only one is used, and its count is the gate's place), cells joined by a
 * drawn line, and the cells of a corridor along with one of its ends. Not both ends: they
 * are apart if the loop doesn't take the corridor.
 */
function shareCounts({ start, gates, gateOf, to }: Board, live: boolean[][], drawn: boolean[][]): number[] {
  const shared = to.map((_, x) => x);
  for (const { cells } of gates) {
    const [head, ...rest] = cells.filter((x) => x !== start && live[x].includes(true));
    for (const x of rest) shared[x] = head;
  }
  const plain = (x: number) => x !== start && gateOf[x] < 0;
  const plains = [...to.keys()].filter(plain);
  for (const cells of groupsOf(plains, (x) => to[x].filter((y, d) => drawn[x][d] && plain(y)))) {
    for (const x of cells) shared[x] = cells[0];
  }
  const near = to.map((ways, x) => ways.filter((y, d) => y >= 0 && (live[x][d] || live[y][back(d)])));
  const corridor = (x: number) => plain(x) && near[x].length === 2 && !drawn[x].includes(true);
  for (const cells of groupsOf([...near.keys()].filter(corridor), (x) => near[x].filter(corridor))) {
    const end = cells.flatMap((x) => near[x]).find((y) => plain(y) && !corridor(y));
    for (const x of cells) shared[x] = end === undefined ? cells[0] : shared[end];
  }
  return shared;
}

/**
 * Conflicts per cell before the search first starts over: 2000 for a 17x17, best over 340
 * shuffled ones. On a 64x50 that is too few to finish in and only costs another encoding.
 */
const FIRST_ATTEMPT = 7;

/**
 * A SAT encoding of the walk round the loop: a variable per way along every segment, and per
 * cell how many gates have been crossed on reaching it, in unary. The count goes up by one
 * at a gate and stays the same elsewhere, which puts the numbered gates in order. Each place
 * in the order also has exactly one gate; without that clause a 17x17 can take 40x longer.
 * Loops away from the start are cut out lazily.
 *
 * Most orders of the variables settle a 17x17 in 0.1 s and one in twenty gets lost for ten
 * seconds or more on some boards, hence the attempts.
 */
export function classifySlalom(canon: SlalomCanon, budget?: SearchBudget, options?: SatOptions) {
  const board = readBoard(canon);
  if (!board) return { verdict: "none" as const, solution: null };
  const { start, gates, gateOf, to } = board;
  const { live, drawn, counts, places } = deduce(board);
  const sharedWith = shareCounts(board, live, drawn);
  return classifySatInAttempts<{ trail: SlalomTrail }>(FIRST_ATTEMPT * to.length, (cnf) => {
    const total = gates.length;

    /** go[x][d]: the loop leaves x in direction d; -1 where it can't. */
    const go = to.map((ways, x) => ways.map((_, d) => (live[x][d] ? cnf.fresh() : -1)));
    /** The same for the way back in: the literal of the step from there to x, or -1. */
    const from = to.map((ways) => ways.map((y, d) => (y < 0 ? -1 : go[y][back(d)])));
    go.forEach((ways, x) => ways.forEach((q, d) => drawn[x][d] && cnf.clause(...[q, from[x][d]].filter((p) => p >= 0))));
    const used = to.map((_, x) => {
      const out = go[x].filter((q) => q >= 0);
      const into = from[x].filter((q) => q >= 0);
      cnf.atMost(1, out);
      cnf.atMost(1, into);
      go[x].forEach((q, d) => q >= 0 && from[x][d] >= 0 && cnf.clause(q ^ 1, from[x][d] ^ 1));
      const on = cnf.any(out);
      cnf.clause(on ^ 1, ...into);
      for (const q of into) cnf.clause(q ^ 1, on);
      return on;
    });
    cnf.clause(used[start]);
    for (const { cells } of gates) cnf.exactly(1, cells.map((x) => used[x]));

    /**
     * past[x][k]: more than k gates are crossed once the loop is at x, a gate there included;
     * a constant where deduction settles it, and the same literal as for k-1 where k is no
     * count x can have.
     */
    const past = to.map((_, x): (number | boolean)[] => {
      if (x === start || sharedWith[x] !== x) return [];
      const can = gateOf[x] < 0 ? counts[x] : places[gateOf[x]];
      const low = can.indexOf(1);
      const high = can.lastIndexOf(1);
      let q = -1;
      return gates.map((_, k) => {
        if (k < low) return true;
        if (k >= high) return false;
        if (!can[k]) return q;
        const next = cnf.fresh();
        if (q >= 0) cnf.clause(next ^ 1, q);
        return (q = next);
      });
    });
    const own = gateOf[start];
    const first = cnf.fresh();
    if (own < 0) cnf.clause(first ^ 1);
    past[start] = gates.map((_, k) => (k === 0 ? first : false));
    /** "More than k" at x: null is true and [] false. */
    const over = (x: number, k: number): number[] | null => {
      if (k < 0 || k >= total) return k < 0 ? null : [];
      const q = past[sharedWith[x]][k];
      return typeof q === "number" ? [q] : q ? null : [];
    };
    /** `a` implies `b`, given the literals `when`. */
    const implies = (when: number[], a: number[] | null, b: number[] | null) => {
      if (b !== null && a?.length !== 0) cnf.clause(...when.map((q) => q ^ 1), ...(a ?? []).map((q) => q ^ 1), ...b);
    };

    // The start's own gate counts as the first crossed or as the last. The players read the
    // order off the loop's first way out of the start (right, left, down, up), the start's
    // gate last, and accept that or its reverse: so last that way round, first the other.
    if (own >= 0) {
      const ways = [1, 3, 2, 0].filter((d) => to[start][d] >= 0);
      ways.forEach((d, i) => {
        for (const e of ways.slice(i + 1)) {
          if (go[start][d] >= 0 && from[start][e] >= 0) cnf.clause(go[start][d] ^ 1, from[start][e] ^ 1, first ^ 1);
          if (go[start][e] >= 0 && from[start][d] >= 0) cnf.clause(go[start][e] ^ 1, from[start][d] ^ 1, first);
        }
      });
      const { place } = gates[own];
      if (place > 0) {
        if (place > 1) cnf.clause(first ^ 1);
        if (place < total) cnf.clause(first);
      }
    }
    to.forEach((ways, x) => {
      cnf.checkTime();
      ways.forEach((y, d) => {
        const arc = go[x][d];
        if (arc < 0) return;
        if (y !== start) {
          const crossed = gateOf[y] >= 0 ? 1 : 0;
          if (!crossed && sharedWith[x] === sharedWith[y]) return;
          for (let k = 0; k <= total; k++) {
            implies([arc], over(x, k - crossed), over(y, k));
            implies([arc], over(y, k), over(x, k - crossed));
          }
        } else if (own < 0) implies([arc], null, over(x, total - 1));
        else {
          // All are crossed on the way back, the start's own too if it was the first.
          implies([arc], null, over(x, total - 2));
          implies([arc, first], null, over(x, total - 1));
          implies([arc, first ^ 1], over(x, total - 1), []);
        }
      });
    });

    const isAt = (x: number, place: number) => [over(x, place - 1), over(x, place)] as const;
    /** Place -> the literals "this gate has it", for the places without a numbered gate. */
    const free = new Map(gates.map((_, i): [number, number[]] => [i + 1, []]));
    for (const { place } of gates) free.delete(place);
    gates.forEach(({ cells, place }, g) => {
      if (g === own) return;
      // Every cell of the gate that the loop can use has the gate's count.
      const x = cells.find((y) => sharedWith[y] === y && gateOf[y] === g)!;
      if (x === undefined) return;
      const mine = [...free].flatMap(([p, all]): [number, number][] => {
        if (place > 0 || !places[g][p]) return [];
        const q = cnf.fresh();
        all.push(q);
        return [[p, q]];
      });
      if (place === 0) cnf.exactly(1, mine.map(([, q]) => q));
      for (const [p, q] of mine) {
        const [reached, passed] = isAt(x, p);
        implies([q], null, reached);
        implies([q], passed, []);
      }
    });
    // With the start on a gate, that one has the first or last place, whichever way it is.
    if (own < 0) for (const all of free.values()) cnf.exactly(1, all);

    const segments = segmentsOf(canon.cells.length, canon.cells[0].length);
    const line = segments.segments.map(([a, b]) => {
      const d = b === a + 1 ? 1 : 2;
      const either = [go[a][d], from[a][d]].filter((q) => q >= 0);
      return either.length === 0 ? null : cnf.any(either);
    });
    return () => {
      const joined = (x: number) => to[x].filter((_, d) => [go[x][d], from[x][d]].some((q) => q >= 0 && cnf.on(q)));
      const loops = groupsOf([start, ...used.flatMap((q, x) => (cnf.on(q) && x !== start ? [x] : []))], joined);
      for (const loop of loops.slice(1)) {
        const inside = new Set(loop);
        const leaving = loop.flatMap((x) => go[x].filter((q, d) => q >= 0 && !inside.has(to[x][d])));
        for (const x of loop) cnf.clause(used[x] ^ 1, ...leaving);
      }
      if (loops.length > 1) return null;
      const { edges } = toEdges(segments, (s) => line[s] !== null && cnf.on(line[s]!));
      // The segments alone: a loop and its reverse are one answer.
      return { solution: { trail: edges }, key: line.flatMap((q) => (q !== null && cnf.on(q) ? [q] : [])) };
    };
  }, budget, options);
}
