import { SearchBudget } from "../../drivers";
import { classifySatInAttempts, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { DIRS, segmentsOf, toEdges } from "../loop/segments";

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

interface Board {
  start: number;
  /** Gate -> its cells, and its place in the order (1-based) or 0. */
  gates: { cells: number[]; place: number }[];
  /** Cell -> its gate or -1. */
  gateOf: number[];
  /** Cell -> per direction (up, right, down, left) the cell a segment could lead to, or -1. */
  to: number[][];
}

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

/** Conflicts before the search first starts over. Over 340 shuffled 17x17s 2000 did best. */
const FIRST_ATTEMPT = 2000;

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
  return classifySatInAttempts<{ trail: SlalomTrail }>(FIRST_ATTEMPT, (cnf) => {
    const board = readBoard(canon);
    if (!board) {
      cnf.clause();
      return () => null;
    }
    const { start, gates, gateOf, to } = board;
    const total = gates.length;
    const back = (d: number) => (d + 2) % 4;

    /** go[x][d]: the loop leaves x in direction d; -1 where it can't. */
    const go = to.map((ways) => ways.map((y) => (y < 0 ? -1 : cnf.fresh())));
    const used = to.map((ways, x) => {
      const out = go[x].filter((q) => q >= 0);
      const into = ways.flatMap((y, d) => (y < 0 ? [] : [go[y][back(d)]]));
      cnf.atMost(1, out);
      cnf.atMost(1, into);
      ways.forEach((y, d) => y > x && cnf.clause(go[x][d] ^ 1, go[y][back(d)] ^ 1));
      const on = cnf.any(out);
      cnf.clause(on ^ 1, ...into);
      for (const q of into) cnf.clause(q ^ 1, on);
      return on;
    });
    cnf.clause(used[start]);
    for (const { cells } of gates) cnf.exactly(1, cells.map((x) => used[x]));

    /** past[x][k]: more than k gates are crossed once the loop is at x, a gate there included. */
    const past = to.map(() => {
      const more = gates.map(cnf.fresh);
      more.forEach((q, k) => k > 0 && cnf.clause(q ^ 1, more[k - 1]));
      return more;
    });
    /** "More than k", with the constants beyond the ends. */
    const over = (x: number, k: number): number[] | null => (k < 0 ? null : k < total ? [past[x][k]] : []);
    /** `a` implies `b`, given the literal `when`; null is true and [] false. */
    const implies = (when: number, a: number[] | null, b: number[] | null) => {
      if (b !== null && a?.length !== 0) cnf.clause(when ^ 1, ...(a ?? []).map((q) => q ^ 1), ...b);
    };

    // The start's own gate counts as the first crossed or as the last. The players read the
    // order off the loop's first way out of the start (right, left, down, up), the start's
    // gate last, and accept that or its reverse: so last that way round, first the other.
    const own = gateOf[start];
    const first = past[start][0];
    past[start].forEach((q, k) => (k > 0 || own < 0) && cnf.clause(q ^ 1));
    if (own >= 0) {
      const ways = [1, 3, 2, 0].filter((d) => go[start][d] >= 0);
      ways.forEach((d, i) => {
        for (const e of ways.slice(i + 1)) {
          cnf.clause(go[start][d] ^ 1, go[to[start][e]][back(e)] ^ 1, first ^ 1);
          cnf.clause(go[start][e] ^ 1, go[to[start][d]][back(d)] ^ 1, first);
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
        if (y < 0) return;
        const arc = go[x][d];
        if (y !== start) {
          const crossed = gateOf[y] >= 0 ? 1 : 0;
          for (let k = 0; k <= total; k++) {
            implies(arc, over(x, k - crossed), over(y, k));
            implies(arc, over(y, k), over(x, k - crossed));
          }
        } else if (own < 0) cnf.clause(arc ^ 1, past[x][total - 1]);
        else {
          // All are crossed on the way back, the start's own too if it was the first.
          implies(arc, null, over(x, total - 2));
          cnf.clause(arc ^ 1, first ^ 1, past[x][total - 1]);
          cnf.clause(arc ^ 1, first, past[x][total - 1] ^ 1);
        }
      });
    });

    const isAt = (x: number, place: number) => [over(x, place - 1), over(x, place)] as const;
    /** Place -> the literals "this gate has it", for the places without a numbered gate. */
    const free = new Map(gates.map((_, i): [number, number[]] => [i + 1, []]));
    for (const { place } of gates) free.delete(place);
    gates.forEach(({ cells, place }, g) => {
      if (g === own) return;
      const mine = [...free].map(([p, all]): [number, number] => {
        const q = place > 0 ? -1 : cnf.fresh();
        if (place === 0) all.push(q);
        return [p, q];
      });
      if (place === 0) cnf.exactly(1, mine.map(([, q]) => q));
      for (const x of cells) {
        if (place > 0) {
          const [reached, passed] = isAt(x, place);
          implies(used[x], null, reached);
          implies(used[x], passed, []);
        }
        for (const [p, q] of place > 0 ? [] : mine) {
          const [reached, passed] = isAt(x, p);
          cnf.clause(used[x] ^ 1, q ^ 1, ...(reached ?? []));
          if (passed?.length) cnf.clause(used[x] ^ 1, q ^ 1, passed[0] ^ 1);
        }
      }
    });
    // With the start on a gate, that one has the first or last place, whichever way it is.
    if (own < 0) for (const all of free.values()) cnf.exactly(1, all);

    const segments = segmentsOf(canon.cells.length, canon.cells[0].length);
    const line = segments.segments.map(([a, b]) => {
      const d = b === a + 1 ? 1 : 2;
      return to[a][d] < 0 ? null : cnf.any([go[a][d], go[b][back(d)]]);
    });
    return () => {
      const joined = (x: number) => to[x].filter((y, d) => y >= 0 && (cnf.on(go[x][d]) || cnf.on(go[y][back(d)])));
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
