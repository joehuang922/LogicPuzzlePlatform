import { SearchBudget } from "../../drivers";
import { Cnf, classifySatInAttempts, groupsOf } from "../../sat/classify";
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
 * Cell -> the cell whose leg (see below) it shares, so that one set of variables does for both: the
 * cells of a gate (only one is used), cells joined by a
 * drawn line, and the cells of a corridor along with one of its ends. Not both ends: they
 * are apart if the loop doesn't take the corridor.
 */
function shareLegs({ start, gates, gateOf, to }: Board, live: boolean[][], drawn: boolean[][]): number[] {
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
 * Colours the corners between the cells, true inside the loop: a segment is on the loop when
 * the corners on its two sides differ, and the edge of the board is outside. `left` is the
 * colour on the left hand of someone leaving cell x in direction d, and `clockwise` a free
 * literal for the way round.
 */
function colourSides(cnf: Cnf, rows: number, cols: number, seg: number[][]) {
  const width = cols + 1;
  /** The corners on either hand when leaving x: left, right. */
  const sides = (x: number, d: number): [number, number] => {
    const up = Math.floor(x / cols) * width + (x % cols);
    const round = [up, up + 1, up + width + 1, up + width];
    return [round[d], round[(d + 1) % 4]];
  };
  /** Corners with no segment between them have one colour. */
  const same: number[][] = Array.from({ length: (rows + 1) * width }, () => []);
  const join = (a: number, b: number) => (same[a].push(b), same[b].push(a));
  for (let c = 0; c < cols; c++) (join(c, c + 1), join(rows * width + c, rows * width + c + 1));
  for (let r = 0; r < rows; r++) (join(r * width, (r + 1) * width), join(r * width + cols, (r + 1) * width + cols));
  const between = seg.flatMap((ways, x) => [1, 2].filter((d) => (d === 1 ? x % cols < cols - 1 : x < (rows - 1) * cols)).map((d) => ({ q: ways[d], sides: sides(x, d) })));
  for (const { q, sides: [a, b] } of between) if (q < 0) join(a, b);
  const colour: number[] = [];
  for (const group of groupsOf([...same.keys()], (a) => same[a])) {
    const q = cnf.fresh();
    for (const a of group) colour[a] = q;
  }
  cnf.clause(colour[0] ^ 1);
  for (const { q, sides } of between) {
    if (q < 0) continue;
    const [a, b] = sides.map((corner) => colour[corner]);
    if (a === b) {
      cnf.clause(q ^ 1);
      continue;
    }
    cnf.clause(q ^ 1, a, b);
    cnf.clause(q ^ 1, a ^ 1, b ^ 1);
    cnf.clause(q, a ^ 1, b);
    cnf.clause(q, a, b ^ 1);
  }
  return { left: (x: number, d: number) => colour[sides(x, d)[0]], clockwise: cnf.fresh() };
}

/** Conflicts per cell before the search first starts over; see docs/slalom. */
const FIRST_ATTEMPT = 20;

/**
 * A SAT encoding of the loop: a variable per segment, two or no segments at each cell, one
 * cell used of each gate. For the order, the numbered gates cut the loop into legs, from the
 * start to the first of them, to the next, and so on back to the start. Each cell has a leg,
 * the same all along the loop until it crosses a numbered gate, which has one leg on either
 * side of it. An unnumbered gate's leg matters, its place in the leg doesn't, so what counts
 * is how many each leg crosses. A cell also has a tally of those crossed in its leg so far:
 * it starts at 0, ends at the leg's number, and stops loops that don't pass the start from
 * crossing gates at all.
 *
 * The way round the loop comes from colouring the board inside and outside of it (see
 * `colourSides`): the inside is on the same hand all the way, so at every numbered gate too.
 *
 * Loops away from the start are cut out lazily. Some orders of the variables take many times
 * as long as others, hence the attempts.
 */
export function classifySlalom(canon: SlalomCanon, budget?: SearchBudget, options?: SatOptions) {
  const board = readBoard(canon);
  if (!board) return { verdict: "none" as const, solution: null };
  const { start, gates, gateOf, to } = board;
  const total = gates.length;
  const own = gateOf[start];
  // The start's own gate is the first crossed or the last.
  if (own >= 0 && gates[own].place > 1 && gates[own].place < total) return { verdict: "none" as const, solution: null };
  const { live, drawn, counts, places } = deduce(board);
  const sharedWith = shareLegs(board, live, drawn);

  /** The numbered gates in order: leg i runs up to the i-th, the last leg back to the start. */
  const numbered = gates.flatMap(({ place }, g) => (place > 0 && g !== own ? [g] : [])).sort((a, b) => gates[a].place - gates[b].place);
  const marks = [0, ...numbered.map((g) => gates[g].place), total + 1];
  const lastLeg = numbered.length;
  /** Leg -> the unnumbered gates on it, the start's own included. */
  const sizes = marks.slice(1).map((m, i) => m - marks[i] - 1);
  const longest = Math.max(...sizes);
  const legOf = new Map(numbered.map((g, i) => [g, i]));
  /** Not the start nor on a numbered gate: a cell with one leg and one tally. */
  const plain = (x: number) => x !== start && !legOf.has(gateOf[x]);
  const onGate = (x: number) => Number(gateOf[x] >= 0);
  /** Gates crossed so far -> the leg. */
  const legAt = Array.from({ length: total + 1 }, (_, k) => marks.findIndex((m, i) => k >= m && k < marks[i + 1]));

  return classifySatInAttempts<{ trail: SlalomTrail }>(FIRST_ATTEMPT * to.length, (cnf) => {
    /** seg[x][d]: the loop has the segment from x in direction d; -1 where it can't. */
    const seg = to.map((ways) => ways.map(() => -1));
    to.forEach((ways, x) => {
      for (const d of [1, 2]) {
        const y = ways[d];
        if (y < 0 || !(live[x][d] || live[y][back(d)])) continue;
        seg[x][d] = seg[y][back(d)] = cnf.fresh();
        if (drawn[x][d]) cnf.clause(seg[x][d]);
      }
    });
    const used = seg.map((ways) => {
      const here = ways.filter((q) => q >= 0);
      const on = cnf.any(here);
      here.forEach((q, i) => cnf.clause(q ^ 1, ...here.filter((_, j) => j !== i)));
      cnf.atMost(2, here);
      return on;
    });
    cnf.clause(used[start]);
    for (const { cells } of gates) cnf.exactly(1, cells.map((x) => used[x]));

    // The start's own gate counts as the first crossed or as the last. The players read the
    // order off the loop's first way out of the start (right, left, down, up), the start's
    // gate last, and accept that or its reverse: so last that way round, first the other.
    const first = cnf.fresh();
    if (own < 0) cnf.clause(first ^ 1);
    else if (gates[own].place > 0 && total > 1) cnf.clause(gates[own].place === 1 ? first : first ^ 1);

    const { left, clockwise } = colourSides(cnf, canon.cells.length, canon.cells[0].length, seg);
    /** Going from x in direction d along the loop if `ahead`, else against it. */
    const heads = (x: number, d: number, ahead: number) => {
      const inside = left(x, d);
      // Ahead and inside on the left means anticlockwise; flipping any one flips another.
      for (const [a, b, c] of [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]]) {
        cnf.clause(seg[x][d] ^ 1, ahead ^ a, inside ^ b, clockwise ^ c);
      }
    };

    /** Does the cell stand for those it shares a leg and a tally with? */
    const leads = (x: number) => plain(x) && sharedWith[x] === x && seg[x].some((q) => q >= 0);
    /** Cell -> leg -> "it is in that leg". */
    const legs = to.map((_, x): Map<number, number> => {
      if (lastLeg === 0 || !leads(x)) return new Map();
      const can = onGate(x) ? places[gateOf[x]] : counts[x];
      const mine = new Map([...new Set(legAt.filter((_, k) => can[k]))].map((i) => [i, cnf.fresh()]));
      // Of a gate's legs exactly one counts it. Other cells need no such clauses: along the
      // loop the numbered gates settle the leg.
      cnf.clause(...mine.values());
      if (onGate(x)) cnf.atMost(1, [...mine.values()]);
      return mine;
    });
    /** tally[x][k]: more than k unnumbered gates of its leg are crossed once the loop is at x. */
    const tally = to.map((_, x) => {
      if (!leads(x)) return [];
      const more = Array.from({ length: longest }, cnf.fresh);
      more.forEach((q, k) => k > 0 && cnf.clause(q ^ 1, more[k - 1]));
      if (onGate(x)) cnf.clause(...more.slice(0, 1));
      return more;
    });
    /** At a numbered gate's cell: is the earlier leg on its up or left side? */
    const turned = to.map((_, x) => (legOf.has(gateOf[x]) ? cnf.fresh() : -1));
    /** At the start: does the loop set out this way? */
    const out = seg[start].map(() => cnf.fresh());
    [1, 3, 2, 0].forEach((d, i, order) => {
      for (const e of order.slice(i + 1)) {
        const [a, b] = [seg[start][d], seg[start][e]];
        if (a < 0 || b < 0) continue;
        cnf.clause(a ^ 1, b ^ 1, out[d], out[e]);
        cnf.clause(a ^ 1, b ^ 1, out[d] ^ 1, out[e] ^ 1);
        // Without a numbered gate elsewhere either way round will do.
        if (own < 0 || lastLeg === 0) continue;
        cnf.clause(a ^ 1, b ^ 1, out[d] ^ 1, first ^ 1);
        cnf.clause(a ^ 1, b ^ 1, out[d], first);
      }
    });
    /** At a numbered gate's cell: is side d the one with the earlier leg? */
    const before = (x: number, d: number) => turned[x] ^ (d === 0 || d === 3 ? 0 : 1);
    /** The literal "x has leg i on its side d", or -1 if it can't. */
    const leg = (x: number, d: number, i: number): number => {
      if (x === start) return i === 0 ? out[d] : i === lastLeg ? out[d] ^ 1 : -1;
      const gate = legOf.get(gateOf[x]);
      if (gate === undefined) return legs[sharedWith[x]].get(i) ?? -1;
      return i === gate ? before(x, d) : i === gate + 1 ? before(x, d) ^ 1 : -1;
    };

    seg[start].forEach((q, d) => q >= 0 && heads(start, d, out[d]));
    turned.forEach((ahead, x) => {
      // Right and down lead away from the earlier leg if that is on the left or up side.
      if (ahead >= 0) for (const d of [1, 2]) if (seg[x][d] >= 0) heads(x, d, ahead);
    });

    /** Given `when`, the tally at y is that at x plus `up`. */
    const adds = (when: number[], x: number, y: number, up: number) => {
      const [a, b] = [tally[sharedWith[x]], tally[sharedWith[y]]];
      const unless = when.map((q) => q ^ 1);
      for (let k = 0; k <= longest; k++) {
        const now = k < longest ? [b[k]] : [];
        if (k < up) {
          cnf.clause(...unless, ...now);
          continue;
        }
        const was = k - up < longest ? [a[k - up]] : [];
        if (was.length > 0) cnf.clause(...unless, was[0] ^ 1, ...now);
        if (now.length > 0) cnf.clause(...unless, now[0] ^ 1, ...was);
      }
    };
    /** Given `when`, the tally at x is n. */
    const is = (when: number[], x: number, n: number) => {
      const more = tally[sharedWith[x]];
      const unless = when.map((q) => q ^ 1);
      if (n < 0 || n > longest) cnf.clause(...unless);
      else {
        if (n > 0) cnf.clause(...unless, more[n - 1]);
        if (n < longest) cnf.clause(...unless, more[n] ^ 1);
      }
    };
    /** Given `when`, x is the last cell of leg i. The start's own gate has no part in a tally. */
    const ends = (when: number[], x: number, i: number) => {
      if (own < 0 || (i > 0 && i < lastLeg)) return is(when, x, sizes[i]);
      if (lastLeg === 0) return is(when, x, sizes[i] - 1);
      const counted = i === 0 ? first : first ^ 1;
      is([...when, counted], x, sizes[i] - 1);
      is([...when, counted ^ 1], x, sizes[i]);
    };

    to.forEach((ways, x) => {
      cnf.checkTime();
      ways.forEach((y, d) => {
        const q = seg[x][d];
        if (q < 0) return;
        if (plain(x) && !plain(y)) {
          // Towards a numbered gate or the start, or just away from it.
          const gate = y === start ? lastLeg : legOf.get(gateOf[y])!;
          const leaving = y === start ? out[back(d)] : before(y, back(d)) ^ 1;
          ends([q, leaving ^ 1], x, gate);
          is([q, leaving], x, onGate(x));
        }
        if (y < x) return;
        if (lastLeg > 0) {
          for (let i = 0; i <= lastLeg; i++) {
            const [a, b] = [leg(x, d, i), leg(y, back(d), i)];
            if (a === b) continue;
            if (a >= 0) cnf.clause(q ^ 1, a ^ 1, ...(b < 0 ? [] : [b]));
            if (b >= 0) cnf.clause(q ^ 1, b ^ 1, ...(a < 0 ? [] : [a]));
          }
        }
        if (!plain(x) || !plain(y)) return;
        if (onGate(x) || onGate(y)) {
          const ahead = cnf.fresh();
          heads(x, d, ahead);
          adds([q, ahead], x, y, onGate(y));
          adds([q, ahead ^ 1], y, x, onGate(x));
        } else if (sharedWith[x] !== sharedWith[y]) adds([q], x, y, 0);
      });
    });

    if (lastLeg > 0) {
      // A cell with fewer than two ways on in a leg isn't used in it.
      to.forEach((ways, x) => {
        if (!plain(x) || (!onGate(x) && sharedWith[x] !== x)) return;
        for (const [i, q] of legs[sharedWith[x]]) {
          if (ways.filter((y, d) => seg[x][d] >= 0 && leg(y, back(d), i) >= 0).length < 2) cnf.clause(q ^ 1, used[x] ^ 1);
        }
      });
      sizes.forEach((count, i) => {
        const crossed = gates.flatMap(({ cells }, g) => {
          const x = g === own ? undefined : cells.find((y) => legs[y].size > 0);
          return x === undefined ? [] : (legs[x].get(i) ?? []);
        });
        // The start's own gate is in the first leg or the last.
        if (own >= 0 && i === 0) crossed.push(first);
        if (own >= 0 && i === lastLeg) crossed.push(first ^ 1);
        if (count === 1) {
          // Written out: the search learns more from this than from a counter.
          cnf.clause(...crossed);
          cnf.atMost(1, crossed);
        } else cnf.exactly(count, crossed);
      });
    }

    const segments = segmentsOf(canon.cells.length, canon.cells[0].length);
    const line = segments.segments.map(([a, b]) => seg[a][b === a + 1 ? 1 : 2]);
    return () => {
      const joined = (x: number) => to[x].filter((_, d) => seg[x][d] >= 0 && cnf.on(seg[x][d]));
      const loops = groupsOf([start, ...used.flatMap((q, x) => (cnf.on(q) && x !== start ? [x] : []))], joined);
      for (const loop of loops.slice(1)) {
        const inside = new Set(loop);
        const leaving = loop.flatMap((x) => seg[x].filter((q, d) => q >= 0 && !inside.has(to[x][d])));
        for (const x of loop) cnf.clause(used[x] ^ 1, ...leaving);
      }
      if (loops.length > 1) return null;
      const { edges } = toEdges(segments, (s) => line[s] >= 0 && cnf.on(line[s]));
      return { solution: { trail: edges }, key: line.filter((q) => q >= 0 && cnf.on(q)) };
    };
  }, budget, options);
}
