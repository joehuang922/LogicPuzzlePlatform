/**
 * Local swaps between Number Link answers, used to break symmetry in the SAT gate.
 *
 * Take a short closed loop of grid edges that are ON and OFF by turns. Toggling them
 * keeps every cell's edge count, and when the path pieces between the loop's cells join
 * up the same ends before and after, the result is another answer whatever the rest of
 * the board does. The smallest one hands a path's two-cell bump to the path beside it.
 *
 * Order the edges by cell (row, then column), right before down, and the answers
 * lexicographically, OFF first. Each swap here starts with its loop's first edge ON and
 * turns it OFF, so it always goes down in that order (see `sat.ts` for why forbidding
 * them all still proves uniqueness).
 *
 * Generated rather than listed: every such loop up to `maxLoop` edges, with the joining
 * edges (up to `maxOn` ON edges in all) that make the swap safe.
 */
export interface Swap {
  /** Edges ON before the swap, by [row, col, 0 right | 1 down] offset; the loop's come first. */
  on: Offset[];
  /** Of the loop's OFF edges, those that aren't OFF anyway given `on`. */
  off: Offset[];
  /** How many of `on` are on the loop (the rest join its corners and stay ON). */
  loopOn: number;
  /** The loop's OFF edges, which the swap turns ON. */
  turnsOn: Offset[];
}
export type Offset = [number, number, 0 | 1];

const W = 64;
const ORIGIN = 32 * W + 32;
const STEPS = [1, W, -1, -W];
const edgeKey = (a: number, b: number) => Math.min(a, b) * 2 + (Math.abs(a - b) === W ? 1 : 0);
const offset = (key: number): Offset => {
  const v = key >> 1;
  return [Math.floor(v / W) - 32, (v % W) - 32, (key & 1) as 0 | 1];
};

export function generateSwaps(maxLoop: number, maxOn: number): Swap[] {
  const found: { swap: Swap; on: Set<number>; off: Set<number> }[] = [];

  const consider = (loop: number[], joins: number[][]) => {
    const n = loop.length;
    // Partner of each corner by the loop's ON edges (0-1, 2-3, ...), its OFF ones, and the joins.
    const joined = new Map<number, number>();
    for (const j of joins) {
      joined.set(j[0], j[j.length - 1]);
      joined.set(j[j.length - 1], j[0]);
    }
    const at = new Map(loop.map((x, i) => [x, i]));
    const before = (x: number) => loop[at.get(x)! ^ 1];
    const after = (x: number) => loop[(at.get(x)! % 2 ? at.get(x)! + 1 : at.get(x)! + n - 1) % n];
    const free = loop.filter((x) => !joined.has(x));
    const follow = (x: number, partner: (y: number) => number): [number, number] => {
      let seen = 1;
      for (let y = partner(x); ; y = partner(joined.get(y)!), seen++) if (!joined.has(y)) return [y, seen];
    };
    let links = 0;
    for (const x of free) {
      const [a, count] = follow(x, after);
      if (a !== follow(x, before)[0]) return;
      links += count;
    }
    if (links !== n) return; // the rest of the loop would close on itself
    const on = [];
    for (let i = 0; i < n; i += 2) on.push(edgeKey(loop[i], loop[i + 1]));
    const loopOn = on.length;
    for (const j of joins) for (let i = 0; i + 1 < j.length; i++) on.push(edgeKey(j[i], j[i + 1]));
    const turnsOn: number[] = [];
    const off: number[] = [];
    for (let i = 1; i < n; i += 2) {
      const [a, b] = [loop[i], loop[(i + 1) % n]];
      turnsOn.push(edgeKey(a, b));
      // OFF anyway when a corner already has its two edges, or it would close a loop.
      if (!joined.has(a) && !joined.has(b) && follow(a, before)[0] !== b) off.push(edgeKey(a, b));
    }
    found.push({
      swap: { on: on.map(offset), off: off.map(offset), loopOn, turnsOn: turnsOn.map(offset) },
      on: new Set(on),
      off: new Set(off),
    });
  };

  /** Try every set of disjoint paths joining corners of `loop`, `room` edges in all. */
  const addJoins = (loop: number[], room: number) => {
    const corners = new Set(loop);
    const loopEdges = new Set(loop.map((x, i) => edgeKey(x, loop[(i + 1) % loop.length])));
    const paths: number[][] = [];
    const grow = (path: number[]) => {
      const x = path[path.length - 1];
      for (const s of STEPS) {
        const y = x + s;
        if (path.includes(y) || loopEdges.has(edgeKey(x, y))) continue;
        if (corners.has(y)) {
          if (y > path[0]) paths.push([...path, y]);
        } else if (path.length < room) grow([...path, y]);
      }
    };
    for (const x of loop) grow([x]);
    const pick = (from: number, joins: number[][], used: Set<number>, left: number) => {
      if (joins.length > 0) consider(loop, joins);
      for (let i = from; i < paths.length; i++) {
        const p = paths[i];
        if (p.length - 1 > left || p.some((x) => used.has(x))) continue;
        pick(i + 1, [...joins, p], new Set([...used, ...p]), left - p.length + 1);
      }
    };
    pick(0, [], new Set(), room);
  };

  // Loops from their first cell, leaving it to the right (so its first edge is ON).
  const walk = (loop: number[]) => {
    const x = loop[loop.length - 1];
    if (x === ORIGIN + W && loop.length >= 4) {
      const room = maxOn - loop.length / 2;
      if (room > 0) addJoins(loop, room);
      return;
    }
    if (loop.length >= maxLoop) return;
    for (const s of STEPS) {
      const y = x + s;
      if (y > ORIGIN && !loop.includes(y)) walk([...loop, y]);
    }
  };
  walk([ORIGIN, ORIGIN + 1]);

  // Drop a swap when a smaller one already forbids it.
  found.sort((a, b) => a.on.size + a.off.size - b.on.size - b.off.size);
  const kept: typeof found = [];
  const byEdge = new Map<number, typeof found>();
  for (const f of found) {
    const covered = [...f.on].some((e) =>
      (byEdge.get(e) ?? []).some((k) => [...k.on].every((x) => f.on.has(x)) && [...k.off].every((x) => f.off.has(x)))
    );
    if (covered) continue;
    kept.push(f);
    const first = Math.min(...f.on);
    byEdge.set(first, [...(byEdge.get(first) ?? []), f]);
  }
  return kept.map((f) => f.swap);
}
