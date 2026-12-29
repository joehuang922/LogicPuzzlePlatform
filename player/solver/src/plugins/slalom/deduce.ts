/** The board as the walk round the loop sees it. */
export interface Board {
  start: number;
  /** Gate -> its cells, and its place in the order (1-based) or 0. */
  gates: { cells: number[]; place: number }[];
  /** Cell -> its gate or -1. */
  gateOf: number[];
  /** Cell -> per direction (up, right, down, left) the cell a segment could lead to, or -1. */
  to: number[][];
}

export interface Deduced {
  /** Cell -> per direction, may the loop leave it that way? */
  live: boolean[][];
  /** Cell -> per direction, is that segment on the loop in every answer (either way along it)? */
  drawn: boolean[][];
  /** Cell -> how many gates (0..total) may have been crossed on reaching it. */
  counts: Uint8Array[];
  /** Gate -> the places (1..total) it can have; none for the start's own. */
  places: Uint8Array[];
}

export const back = (d: number) => (d + 2) % 4;

/**
 * What follows from the gate numbers before any search, all of it necessary for every answer:
 *
 *  - A cell can be reached with k gates crossed only if some walk from the start gets there
 *    with k, taking each numbered gate at its number, and can go on from there to finish with
 *    all of them. On a big board that ties each cell to the numbered gates near it.
 *  - Two gates don't share a place: one that is down to a single place takes it from the
 *    others, and a place left to a single gate is that gate's.
 *  - A segment no such walk takes is out, and so is a cell without both a way in and another
 *    way out (dead ends).
 *  - The loop visits the start and one cell of each gate. A visited cell with two segments
 *    left takes both, one with two drawn takes no more, and a gate crossed at one cell is
 *    shut at its others.
 *  - A segment that would close the drawn lines into a loop missing a gate is out.
 *
 * Repeated until nothing changes.
 */
export function deduce(board: Board): Deduced {
  const { start, gates, gateOf, to } = board;
  const total = gates.length;
  const own = gateOf[start];
  const live = to.map((ways) => ways.map((y) => y >= 0));
  const drawn = to.map((ways) => ways.map(() => false));
  /** Gate -> the places it can have. The start's own gate isn't entered on the way. */
  const taken = new Set(gates.map((g) => g.place));
  const places = gates.map(({ place }, g) => {
    const all = new Uint8Array(total + 1);
    if (g === own) return all;
    for (let p = 1; p <= total; p++) all[p] = Number(place > 0 ? p === place : !taken.has(p));
    return all;
  });
  // The count at the start: 1 if its own gate is the first crossed, 0 if that's the last.
  const place = own < 0 ? 0 : gates[own].place;
  const atStart = [own < 0 || place === 0 || place === total, own >= 0 && (place === 0 || place === 1)];
  /** May the loop come back to the start with k gates crossed before it? */
  const closes = (k: number) => (own < 0 ? k === total : (atStart[1] && k === total) || (atStart[0] && k === total - 1));
  /** The count on stepping to y with k, or -1. */
  const enter = (y: number, k: number) => (gateOf[y] < 0 ? k : k < total && places[gateOf[y]][k + 1] ? k + 1 : -1);

  const width = total + 1;
  let counts: Uint8Array[] = [];
  for (let changed = true; changed; ) {
    changed = false;
    const ahead = new Uint8Array(to.length * width);
    const queue: number[] = [];
    const reach = (x: number, k: number) => {
      if (ahead[x * width + k]) return;
      ahead[x * width + k] = 1;
      queue.push(x * width + k);
    };
    if (atStart[0]) reach(start, 0);
    if (atStart[1]) reach(start, 1);
    const closing: number[] = [];
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i] % width;
      const x = (queue[i] - k) / width;
      to[x].forEach((y, d) => {
        if (!live[x][d]) return;
        if (y === start) {
          if (closes(k)) closing.push(queue[i]);
          return;
        }
        const next = enter(y, k);
        if (next >= 0) reach(y, next);
      });
    }
    // Backwards from the closing step, within what was reached.
    const both = new Uint8Array(to.length * width);
    const rest = [...new Set(closing)];
    for (const s of rest) both[s] = 1;
    for (let i = 0; i < rest.length; i++) {
      const k = rest[i] % width;
      const y = (rest[i] - k) / width;
      if (y === start) continue;
      const before = gateOf[y] < 0 ? k : k - 1;
      to[y].forEach((x, d) => {
        if (x < 0 || !live[x][back(d)]) return;
        const s = x * width + before;
        if (before < 0 || !ahead[s] || both[s]) return;
        both[s] = 1;
        rest.push(s);
      });
    }
    counts = to.map((_, x) => both.subarray(x * width, (x + 1) * width));

    gates.forEach(({ cells }, g) => {
      for (let p = 1; p <= total; p++) {
        if (places[g][p] && !cells.some((x) => x !== start && gateOf[x] === g && counts[x][p])) {
          places[g][p] = 0;
          changed = true;
        }
      }
    });
    const settle = (g: number, p: number) => {
      places.forEach((all, h) => {
        for (let q = 1; q <= total; q++) {
          if (all[q] && (h === g) !== (q === p)) {
            all[q] = 0;
            changed = true;
          }
        }
      });
    };
    places.forEach((all, g) => {
      const left = [...all.keys()].filter((p) => all[p]);
      if (left.length === 1) settle(g, left[0]);
    });
    for (let p = 1; p <= total; p++) {
      if (own >= 0 && (p === 1 || p === total)) continue; // may be the start's own gate's
      const left = gates.flatMap((_, g) => (places[g][p] ? [g] : []));
      if (left.length === 1) settle(left[0], p);
    }

    to.forEach((ways, x) => {
      ways.forEach((y, d) => {
        if (!live[x][d]) return;
        const goes = counts[x].some((on, k) => {
          if (!on) return false;
          if (y === start) return closes(k);
          const next = enter(y, k);
          return next >= 0 && counts[y][next] === 1;
        });
        if (!goes) {
          live[x][d] = false;
          changed = true;
        }
      });
    });
    if (drawLines(board, live, drawn)) changed = true;
  }
  return { live, drawn, counts, places };
}

/** The rules on lines alone, to a fixpoint. Did they shut or draw anything? */
function drawLines({ start, gates, gateOf, to }: Board, live: boolean[][], drawn: boolean[][]): boolean {
  let any = false;
  const all = [0, 1, 2, 3];
  const open = (x: number, d: number) => to[x][d] >= 0 && (live[x][d] || live[to[x][d]][back(d)]);
  const visited = to.map((_, x) => x === start);
  const stack = to.map((_, x) => x);
  const shut = (x: number, d: number) => {
    if (!live[x][d]) return;
    live[x][d] = false;
    any = true;
    stack.push(x, to[x][d]);
  };
  const shutBoth = (x: number, d: number) => {
    shut(x, d);
    shut(to[x][d], back(d));
  };
  const draw = (x: number, d: number) => {
    if (drawn[x][d]) return;
    const y = to[x][d];
    drawn[x][d] = drawn[y][back(d)] = true;
    visited[x] = visited[y] = true;
    any = true;
    stack.push(x, y);
  };
  for (let more = true; more; ) {
    more = false;
    for (let x = stack.pop(); x !== undefined; x = stack.pop()) {
      const here = x;
      const out = all.filter((d) => live[here][d]);
      const into = all.filter((d) => to[here][d] >= 0 && live[to[here][d]][back(d)]);
      for (const d of out) if (!into.some((e) => e !== d)) shut(here, d);
      for (const d of into) if (!out.some((e) => e !== d)) shut(to[here][d], back(d));
      const lines = all.filter((d) => drawn[here][d]);
      const ways = all.filter((d) => open(here, d));
      if (lines.length === 2) for (const d of ways) if (!drawn[here][d]) shutBoth(here, d);
      if (visited[here] && ways.length === 2) for (const d of ways) draw(here, d);
    }
    for (const { cells } of gates) {
      const usable = cells.filter((x) => all.some((d) => open(x, d)));
      const crossed = usable.find((x) => visited[x]) ?? (usable.length === 1 ? usable[0] : -1);
      if (crossed < 0) continue;
      if (!visited[crossed]) {
        visited[crossed] = true;
        stack.push(crossed);
      }
      for (const x of usable) if (x !== crossed) for (const d of all) if (open(x, d)) shutBoth(x, d);
    }
    // Each drawn line, followed from one end to the other.
    const seen = new Set<number>();
    drawn.forEach((ways, x) => {
      if (seen.has(x) || ways.filter(Boolean).length !== 1) return;
      const line = [x];
      seen.add(x);
      for (const at of line) for (const d of all) if (drawn[at][d] && !seen.has(to[at][d])) (seen.add(to[at][d]), line.push(to[at][d]));
      const end = line[line.length - 1];
      const d = to[x].indexOf(end);
      if (d < 0 || drawn[x][d] || !open(x, d)) return;
      if (new Set(line.map((y) => gateOf[y]).filter((g) => g >= 0)).size < gates.length) shutBoth(x, d);
    });
    more = stack.length > 0;
  }
  return any;
}
