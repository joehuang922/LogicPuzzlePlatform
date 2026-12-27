import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { SatSolver, lit } from "../../sat/solver";
import { DoubleChocoCanon, DoubleChocoSolution, bordersOf } from "./model";

/** Gives up ("unknown") past this many listed rooms (memory). */
const MAX_LISTED_ROOMS = 1_000_000;

/** A cell with more rooms than this is left out of the "cells that lose every room" test. */
const MASK_ROOMS = 96;
const WORDS = MASK_ROOMS / 32;

/** While fewer rooms than this are listed, every clue size ends with a full clean-up. */
const SETTLE_ROOMS = 30_000;

/** The eight rotations / reflections, as [a, b, c, d]: (r, c) -> (a r + b c, c r + d c). */
const TRANSFORMS = [
  [1, 0, 0, 1], [0, 1, -1, 0], [-1, 0, 0, -1], [0, -1, 1, 0],
  [1, 0, 0, -1], [0, -1, -1, 0], [-1, 0, 0, 1], [0, 1, 1, 0],
];

/** The gate's verdict for a board, with the borders when it has exactly one answer. */
export function classifyDoubleChoco(canon: DoubleChocoCanon, budget: SearchBudget = {}): { verdict: Verdict; solution: DoubleChocoSolution | null } {
  try {
    const { verdict, owner } = solveByLists(canon, budget);
    return { verdict, solution: owner ? bordersOf(owner, canon.cells.length, canon.cells[0].length) : null };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/**
 * Double Choco by complete room lists, smallest rooms first. Made for the giant boards
 * (44x30 and up), where listing every room at once never ends: rooms without a
 * clue can have any size, and big ones come in astronomical numbers on an open board.
 *
 * 1. Rooms with a clue, by clue size. Their size is known, so each clue cell gets the
 *    complete list of its rooms (a room is listed from the first of its clue cells).
 * 2. Rooms without a clue, by size k = 1, 2, 3, ... A cell that no unlisted room of k or
 *    more cells can reach has a complete list too, and by then the filled-in board leaves
 *    few places for the big rooms.
 * 3. What is left over is an exact cover, solved by SAT.
 *
 * Complete lists prune everything that follows:
 * - a list with one room places it, and an empty one is a contradiction;
 * - a cell in all rooms of another cell's list shares that list;
 * - a room, or a half-grown one, that overlaps every room of some cell outside it is out;
 * - a room must leave areas with as many white as grey cells and space for their clues.
 *
 * Exact: a room is only left out when no answer can hold it. Returns the room id per cell
 * of the only answer. Throws SearchBudgetExceeded past the deadline, or past `maxNodes`
 * steps of growing rooms.
 */
function solveByLists(canon: DoubleChocoCanon, budget: SearchBudget): { verdict: Verdict; owner: Int32Array | null } {
  const R = canon.cells?.length ?? 0;
  const C = canon.cells?.[0]?.length ?? 0;
  const n = R * C;
  const { deadline, maxNodes = Infinity } = budget;
  const none = { verdict: "none" as Verdict, owner: null };
  if (n === 0) return none;

  const colour = new Uint8Array(n);
  const clue = new Int32Array(n);
  /** Side neighbours, and all eight. */
  const near: number[][] = [];
  const around: number[][] = [];
  for (let x = 0; x < n; x++) {
    const r = Math.floor(x / C);
    const c = x % C;
    const cell = canon.cells[r]?.[c];
    colour[x] = cell?.[0] === 1 ? 1 : 0;
    clue[x] = Math.max(0, Math.floor(Number(cell?.[1]) || 0));
    const side: number[] = [];
    const all: number[] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if ((!dr && !dc) || r + dr < 0 || r + dr >= R || c + dc < 0 || c + dc >= C) continue;
        all.push(x + dr * C + dc);
        if (!dr || !dc) side.push(x + dr * C + dc);
      }
    }
    near.push(side);
    around.push(all);
  }

  const checkDeadline = () => {
    if (deadline !== undefined && Date.now() >= deadline) throw new SearchBudgetExceeded(0);
  };

  // --- State -------------------------------------------------------------------------

  /** Not in a placed room. */
  const free = new Uint8Array(n).fill(1);
  /** An unlisted room may still take this cell. */
  const open = new Uint8Array(n).fill(1);
  /** Clue cells whose rooms are all listed. */
  const done = new Uint8Array(n);
  let cluesDone = false;
  const rooms: Int32Array[] = [];
  let alive = new Uint8Array(1024);
  /** Rooms through each cell (dead ones are dropped lazily) and how many are alive. */
  const byCell: number[][] = Array.from({ length: n }, () => []);
  const count = new Int32Array(n);
  /** Cells whose list lost a room since `reduce` last looked at them. */
  const dirty = new Uint8Array(n).fill(1);
  /** Complete lists that changed since the last `sweep`. */
  const changedList = new Uint8Array(n);
  /** Cells whose list is the same as another cell's, for good: no mask of their own. */
  const twin = new Uint8Array(n);
  /** Cells next to one that was filled since the last `sweep`. */
  const byFilled = new Uint8Array(n);
  const owner = new Int32Array(n).fill(-1);
  let placed = 0;
  let dead = false;

  const complete = (x: number) => (clue[x] ? done[x] === 1 : cluesDone && !open[x]);

  const live = (x: number) => (byCell[x] = byCell[x].filter((i) => alive[i]));

  const kill = (i: number) => {
    if (!alive[i]) return;
    alive[i] = 0;
    for (const y of rooms[i]) {
      count[y]--;
      dirty[y] = 1;
    }
  };

  const mark = new Int32Array(n);
  let stamp = 0;

  // --- Areas: what a room leaves behind ----------------------------------------------

  const part = new Int32Array(n);
  const walk = new Int32Array(n);

  /**
   * Would `room` cut its area into parts that are each balanced and big enough for their
   * clues? Only parts that meet the room are looked at, flooded in turns so that a small
   * bad part is found before a big one is walked; the last part standing is not walked.
   */
  const splitsWell = (room: Int32Array): boolean => {
    const inRoom = ++stamp;
    for (const x of room) mark[x] = inRoom;
    const ring = ++stamp;
    let ringSize = 0;
    let first = -1;
    for (let i = 0; i < room.length; i++) {
      const next = around[room[i]];
      for (let j = 0; j < next.length; j++) {
        const y = next[j];
        if (!free[y] || mark[y] === inRoom || mark[y] === ring) continue;
        mark[y] = ring;
        ringSize++;
      }
    }
    // The common case, without allocating: one walk from a side neighbour meets them all.
    for (let i = 0; i < room.length && first < 0; i++) for (const y of near[room[i]]) if (mark[y] === ring) first = y;
    if (first < 0) return true;
    const walked = ++stamp;
    let top = 0;
    walk[top++] = first;
    mark[first] = walked;
    for (let i = 0; i < top; i++) {
      const next = near[walk[i]];
      for (let j = 0; j < next.length; j++) {
        if (mark[next[j]] !== ring) continue;
        mark[next[j]] = walked;
        walk[top++] = next[j];
      }
    }
    if (top === ringSize) return true;
    for (let i = 0; i < top; i++) mark[walk[i]] = ring;
    const seen = ++stamp;
    const parts: number[][] = [];
    for (const x of room) {
      for (const s of near[x]) {
        if (mark[s] !== ring) continue;
        const q = [s];
        mark[s] = seen;
        part[s] = parts.length;
        for (let i = 0; i < q.length; i++) {
          for (const z of near[q[i]]) {
            if (mark[z] !== ring) continue;
            mark[z] = seen;
            part[z] = parts.length;
            q.push(z);
          }
        }
        parts.push(q);
      }
    }
    // Joined around the room already: no cut.
    if (parts.length <= 1) return true;

    const root = parts.map((_, i) => i);
    const find = (a: number) => {
      while (root[a] !== a) a = root[a];
      return a;
    };
    const at = parts.map(() => 0);
    const balance = parts.map(() => 0);
    const size = parts.map(() => 0);
    const most = parts.map(() => 0);
    const closed = parts.map(() => false);
    let left = parts.length;
    while (left > 1) {
      for (let i = 0; i < parts.length && left > 1; i++) {
        if (root[i] !== i || closed[i]) continue;
        let moved = false;
        for (let j = 0; j < parts.length; j++) {
          if (find(j) !== i) continue;
          const q = parts[j];
          for (let turn = 0; turn < 8 && at[j] < q.length; turn++) {
            const x = q[at[j]++];
            moved = true;
            const g = find(j);
            balance[g] += colour[x] ? 1 : -1;
            size[g]++;
            if (clue[x] > most[g]) most[g] = clue[x];
            for (const z of near[x]) {
              if (!free[z] || mark[z] === inRoom) continue;
              if (mark[z] !== seen) {
                mark[z] = seen;
                part[z] = j;
                q.push(z);
                continue;
              }
              const a = find(part[z]);
              const b = find(j);
              if (a === b) continue;
              root[b] = a;
              balance[a] += balance[b];
              size[a] += size[b];
              most[a] = Math.max(most[a], most[b]);
              left--;
            }
          }
        }
        if (moved) continue;
        if (balance[i] !== 0 || 2 * most[i] > size[i]) return false;
        closed[i] = true;
        left--;
      }
    }
    return true;
  };

  /** Every free area must be balanced and big enough for its clues. */
  const areasFit = (): boolean => {
    const seen = ++stamp;
    for (let s = 0; s < n; s++) {
      if (!free[s] || mark[s] === seen) continue;
      const q = [s];
      mark[s] = seen;
      let balance = 0;
      let most = 0;
      for (let i = 0; i < q.length; i++) {
        balance += colour[q[i]] ? 1 : -1;
        most = Math.max(most, clue[q[i]]);
        for (const z of near[q[i]]) {
          if (free[z] && mark[z] !== seen) {
            mark[z] = seen;
            q.push(z);
          }
        }
      }
      if (balance !== 0 || 2 * most > q.length) return false;
    }
    return true;
  };

  // --- Masks: complete lists that a set of cells would empty -------------------------

  // Each cell with a short complete list is a group with one bit per room. `cover` ORs in
  // the rooms that a cell touches; a group with every bit set has lost all its rooms.
  let from = new Int32Array(n + 1);
  let group = new Int32Array(0);
  let bits = new Int32Array(0);
  let full = new Int32Array(0);
  let now = new Int32Array(0);
  let groupCell: number[] = [];
  /** Cells of the room under test: it may use up their lists, being on them. */
  const own = new Uint8Array(n);
  let undo = new Int32Array(1 << 16);
  let undoTop = 0;

  /** Masks of all the short complete lists, or only of those that `changedList` marks. */
  const buildMasks = (changedOnly = false) => {
    groupCell = [];
    const fulls: number[] = [];
    const entries: number[][] = Array.from({ length: n }, () => []);
    for (let x = 0; x < n; x++) {
      if (!free[x] || twin[x] || !complete(x) || count[x] === 0 || count[x] > MASK_ROOMS) continue;
      if (changedOnly && !changedList[x]) continue;
      const g = groupCell.length;
      groupCell.push(x);
      const all = new Array<number>(WORDS).fill(0);
      const per = new Map<number, number[]>();
      live(x).forEach((i, b) => {
        all[b >> 5] |= 1 << (b & 31);
        for (const y of rooms[i]) {
          let e = per.get(y);
          if (!e) per.set(y, (e = new Array<number>(WORDS).fill(0)));
          e[b >> 5] |= 1 << (b & 31);
        }
      });
      fulls.push(...all);
      for (const [y, e] of per) entries[y].push(g, ...e);
    }
    full = Int32Array.from(fulls);
    now = new Int32Array(full.length);
    from = new Int32Array(n + 1);
    for (let x = 0; x < n; x++) from[x + 1] = from[x] + entries[x].length / (WORDS + 1);
    group = new Int32Array(from[n]);
    bits = new Int32Array(from[n] * WORDS);
    let p = 0;
    for (const list of entries) {
      for (let i = 0; i < list.length; i += WORDS + 1, p++) {
        group[p] = list[i];
        for (let w = 0; w < WORDS; w++) bits[p * WORDS + w] = list[i + 1 + w];
      }
    }
    undoTop = 0;
  };

  /** Take cell x; false when some cell loses its last room. Undone by `uncover`. */
  const cover = (x: number): boolean => {
    let ok = true;
    const end = from[x + 1];
    if (from[x] === end) return true;
    const need = undoTop + (end - from[x]) * (WORDS + 1);
    if (need > undo.length) {
      const bigger = new Int32Array(2 * need);
      bigger.set(undo);
      undo = bigger;
    }
    for (let p = from[x]; p < end; p++) {
      const g = group[p];
      undo[undoTop++] = g;
      let lost = true;
      for (let w = 0; w < WORDS; w++) {
        const was = now[g * WORDS + w];
        undo[undoTop++] = was;
        const is = was | bits[p * WORDS + w];
        now[g * WORDS + w] = is;
        if (is !== full[g * WORDS + w]) lost = false;
      }
      if (lost && !own[groupCell[g]]) ok = false;
    }
    return ok;
  };

  const uncover = (to: number) => {
    while (undoTop > to) {
      undoTop -= WORDS + 1;
      const g = undo[undoTop];
      for (let w = 0; w < WORDS; w++) now[g * WORDS + w] = undo[undoTop + 1 + w];
    }
  };

  // --- Deduction on the lists --------------------------------------------------------

  const shared = new Int32Array(n);

  /** Forced rooms, empty lists and cells that share a list, to a fixpoint. */
  const reduce = () => {
    for (let changed = true; changed && !dead; ) {
      changed = false;
      for (let x = 0; x < n; x++) {
        if (!free[x] || !dirty[x] || !complete(x)) continue;
        dirty[x] = 0;
        changedList[x] = 1;
        if (count[x] === 0) {
          dead = true;
          return;
        }
        const list = live(x);
        const touched: number[] = [];
        for (const i of list) for (const y of rooms[i]) if (shared[y]++ === 0) touched.push(y);
        for (const y of touched) {
          const always = shared[y] === list.length;
          shared[y] = 0;
          if (!always || y === x) continue;
          // Every room of x holds y, so y's rooms are x's.
          open[y] = 0;
          if (count[y] !== list.length) {
            for (const i of byCell[y]) if (alive[i] && !rooms[i].includes(x)) kill(i);
            changed = true;
          }
          if (!twin[x]) twin[y] = 1;
        }
        open[x] = 0;
        if (list.length > 1) continue;
        const room = rooms[list[0]];
        for (const y of room) for (const i of byCell[y]) if (i !== list[0]) kill(i);
        for (const y of room) {
          free[y] = 0;
          owner[y] = placed;
          for (const z of around[y]) byFilled[z] = 1;
        }
        placed++;
        changed = true;
      }
    }
  };

  const listed = (i: number) => alive[i] === 1 && free[rooms[i][0]] === 1;

  /**
   * Drop the rooms that take some other cell's last room or cut the board badly. A room
   * passed both tests when it was listed, so only what changed since is tested: the lists
   * that lost a room, and the rooms next to a filled cell.
   */
  const sweep = (): boolean => {
    buildMasks(true);
    const near8 = byFilled.slice();
    changedList.fill(0);
    byFilled.fill(0);
    let dropped = false;
    for (let i = 0; i < rooms.length; i++) {
      if ((i & 255) === 0) checkDeadline();
      if (!listed(i)) continue;
      const room = rooms[i];
      let touches = false;
      let beside = false;
      for (let j = 0; j < room.length; j++) {
        if (from[room[j]] !== from[room[j] + 1]) touches = true;
        if (near8[room[j]]) beside = true;
      }
      let ok = true;
      if (touches) {
        for (let j = 0; j < room.length; j++) own[room[j]] = 1;
        for (let j = 0; j < room.length && ok; j++) ok = cover(room[j]);
        uncover(0);
        for (let j = 0; j < room.length; j++) own[room[j]] = 0;
      }
      if (ok && (!beside || splitsWell(room))) continue;
      kill(i);
      dropped = true;
    }
    return dropped;
  };

  const settle = () => {
    reduce();
    if (!dead && !areasFit()) dead = true;
    while (!dead && sweep()) reduce();
    if (!dead && !areasFit()) dead = true;
  };

  // --- Growing rooms -----------------------------------------------------------------

  // The halves grow in lockstep: under one rotation / reflection a cell joins one half
  // only together with its image in the other. `image` holds the image of each cell of
  // the region the half may use (-1 outside it).
  const image = new Int32Array(n).fill(-1);
  /** Steps, inside the region, to the nearest cell that touches the region's image. */
  const toTouch = new Int32Array(n).fill(-1);
  const queued = new Uint8Array(n);
  const inMate = new Uint8Array(n);
  const half: number[] = [];
  const untried: number[] = [];
  let k = 0;
  let steps = 0;

  // Two independent random numbers per cell: a room is known by its sums.
  const hashA = new Float64Array(n);
  const hashB = new Float64Array(n);
  {
    let seed = 12345;
    const next = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    };
    // 40 bits, so sums over thousands of cells stay exact.
    for (let x = 0; x < n; x++) {
      hashA[x] = next() * 256 + (next() & 255);
      hashB[x] = next() * 256 + (next() & 255);
    }
  }
  const known = new Map<number, number[]>();

  const emit = () => {
    if (!half.some((y) => near[y].some((z) => inMate[z]))) return;
    let a = 0;
    let b = 0;
    for (const y of half) {
      a += hashA[y] + hashA[image[y]];
      b += hashB[y] + hashB[image[y]];
    }
    const same = known.get(a);
    if (same?.includes(b)) return;
    if (same) same.push(b);
    else known.set(a, [b]);
    const room = new Int32Array(2 * k);
    for (let i = 0; i < k; i++) {
      room[i] = half[i];
      room[k + i] = image[half[i]];
    }
    if (!splitsWell(room)) return;
    const id = rooms.length;
    if (id >= MAX_LISTED_ROOMS) throw new SearchBudgetExceeded(steps);
    rooms.push(room);
    if (id >= alive.length) {
      const bigger = new Uint8Array(2 * alive.length);
      bigger.set(alive);
      alive = bigger;
    }
    alive[id] = 1;
    for (const y of room) {
      byCell[y].push(id);
      count[y]++;
    }
  };

  /** Redelmeier's enumeration of the connected halves of k cells, each once. */
  const grow = (start: number, touch: number) => {
    if ((++steps & 1023) === 0) checkDeadline();
    if (steps > maxNodes) throw new SearchBudgetExceeded(steps);
    if (touch > k - half.length) return;
    if (half.length === k) return emit();
    const end = untried.length;
    for (let i = start; i < end; i++) {
      const y = untried[i];
      const mate = image[y];
      const top = undoTop;
      if (cover(y) && cover(mate)) {
        for (const z of near[y]) {
          if (image[z] >= 0 && !queued[z]) {
            queued[z] = 1;
            untried.push(z);
          }
        }
        half.push(y);
        inMate[mate] = 1;
        grow(i + 1, Math.min(touch, toTouch[y]));
        half.pop();
        inMate[mate] = 0;
        while (untried.length > end) queued[untried.pop()!] = 0;
      }
      uncover(top);
    }
  };

  /** List the rooms of k + k cells with x in one half, that half inside `region`. */
  const roomsThrough = (x: number, region: number[]) => {
    if (region.length < k) return;
    const s = ++stamp;
    for (const y of region) mark[image[y]] = s;
    const q: number[] = [];
    for (const y of region) {
      if (near[y].some((z) => mark[z] === s)) {
        toTouch[y] = 0;
        q.push(y);
      }
    }
    for (let i = 0; i < q.length; i++) {
      for (const z of near[q[i]]) {
        if (image[z] >= 0 && toTouch[z] < 0) {
          toTouch[z] = toTouch[q[i]] + 1;
          q.push(z);
        }
      }
    }
    if (q.length && toTouch[x] < k) {
      const top = undoTop;
      if (cover(x) && cover(image[x])) {
        half.length = 0;
        untried.length = 0;
        half.push(x);
        queued[x] = 1;
        for (const z of near[x]) {
          if (image[z] >= 0) {
            queued[z] = 1;
            untried.push(z);
          }
        }
        inMate[image[x]] = 1;
        grow(0, toTouch[x]);
        inMate[image[x]] = 0;
        queued[x] = 0;
        for (const z of untried) queued[z] = 0;
      }
      uncover(top);
    }
    for (const y of region) toTouch[y] = -1;
  };

  // --- 1. Rooms with a clue ----------------------------------------------------------

  /** May cell z be in an unlisted room of clue size k? */
  const fitsClue = (z: number) => free[z] && open[z] && (clue[z] === 0 || (clue[z] === k && !done[z]));

  const dist = new Int32Array(n).fill(-1);

  /** The cells of x's colour that a half of k cells through x can reach. */
  const reach = (x: number): number[] => {
    const q = [x];
    dist[x] = 0;
    for (let i = 0; i < q.length; i++) {
      if (dist[q[i]] === k - 1) continue;
      for (const z of near[q[i]]) {
        if (dist[z] < 0 && colour[z] === colour[x] && fitsClue(z)) {
          dist[z] = dist[q[i]] + 1;
          q.push(z);
        }
      }
    }
    for (const y of q) dist[y] = -1;
    return q;
  };

  const listClueCell = (x: number) => {
    if (reach(x).length < k) return;
    const xr = Math.floor(x / C);
    const xc = x % C;
    const far = 2 * k - 1;
    for (const [a, b, c, d] of TRANSFORMS) {
      for (let r2 = Math.max(0, xr - far); r2 <= Math.min(R - 1, xr + far); r2++) {
        const side = far - Math.abs(r2 - xr);
        for (let c2 = Math.max(0, xc - side); c2 <= Math.min(C - 1, xc + side); c2++) {
          const x2 = r2 * C + c2;
          if (colour[x2] === colour[x] || !fitsClue(x2)) continue;
          const region = [x];
          image[x] = x2;
          dist[x] = 0;
          for (let i = 0; i < region.length; i++) {
            const y = region[i];
            if (dist[y] === k - 1) continue;
            for (const z of near[y]) {
              if (image[z] >= 0 || colour[z] !== colour[x] || !fitsClue(z)) continue;
              const p = Math.floor(z / C) - xr;
              const q = (z % C) - xc;
              const r = r2 + a * p + b * q;
              const s = c2 + c * p + d * q;
              if (r < 0 || s < 0 || r >= R || s >= C) continue;
              const mate = r * C + s;
              if (colour[mate] === colour[x] || !fitsClue(mate)) continue;
              image[z] = mate;
              dist[z] = dist[y] + 1;
              region.push(z);
            }
          }
          roomsThrough(x, region);
          for (const y of region) image[y] = dist[y] = -1;
        }
      }
    }
  };

  settle();
  if (dead) return none;
  const sizes = [...new Set(clue)].filter((v) => v > 0).sort((a, b) => a - b);
  for (const v of sizes) {
    k = v;
    for (;;) {
      // The most confined clue cell first: its list then narrows the others.
      let best = -1;
      let least = Infinity;
      for (let x = 0; x < n; x++) {
        if (clue[x] !== k || !free[x] || done[x] || !open[x]) continue;
        const size = k < 4 ? 0 : reach(x).length;
        if (size < least) {
          least = size;
          best = x;
        }
      }
      if (best < 0) break;
      checkDeadline();
      buildMasks();
      listClueCell(best);
      done[best] = dirty[best] = 1;
      reduce();
      if (dead) return none;
    }
    // Any other cell with this clue shares a listed cell's list.
    for (let x = 0; x < n; x++) if (clue[x] === k) done[x] = dirty[x] = 1;
    if (rooms.length < SETTLE_ROOMS || v === sizes[sizes.length - 1]) settle();
    if (dead) return none;
  }

  // --- 2. Rooms without a clue -------------------------------------------------------

  cluesDone = true;
  dirty.fill(1);

  // A frame is one rotation / reflection plus shift, taking white cells to grey ones. Per
  // frame, its pairs (white cell, grey image) that an unlisted room could hold.
  let frameFrom: Int32Array;
  let frames: number;
  let pairWhite: Int32Array;
  let pairGrey: Int32Array;
  {
    const whites: number[] = [];
    const greys: number[] = [];
    for (let x = 0; x < n; x++) if (free[x] && open[x] && !clue[x]) (colour[x] ? greys : whites).push(x);
    const S = R + C;
    const W = 2 * S;
    const id = (t: number, y: number, g: number) => {
      const [a, b, c, d] = TRANSFORMS[t];
      const p = Math.floor(y / C);
      const q = y % C;
      return (t * W + Math.floor(g / C) - a * p - b * q + S) * W + (g % C) - c * p - d * q + S;
    };
    const at = new Int32Array(8 * W * W + 1);
    for (let t = 0; t < 8; t++) for (const y of whites) for (const g of greys) at[id(t, y, g) + 1]++;
    frames = 8 * W * W;
    for (let i = 0; i < frames; i++) at[i + 1] += at[i];
    frameFrom = at.slice();
    pairWhite = new Int32Array(at[frames]);
    pairGrey = new Int32Array(at[frames]);
    for (let t = 0; t < 8; t++) {
      for (const y of whites) {
        for (const g of greys) {
          const p = at[id(t, y, g)]++;
          pairWhite[p] = y;
          pairGrey[p] = g;
        }
      }
    }
  }

  const waiting = new Int32Array(n).fill(-1);

  /**
   * Visit each piece (a connected region of a frame that touches its image) of k or more
   * white cells, with `image` set. A pair in no such piece is dropped for good: k only
   * grows and cells only close.
   */
  const pieces = (visit: (piece: number[]) => void) => {
    let keptFrames = 0;
    let keptPairs = 0;
    for (let i = 0; i < frames; i++) {
      if ((i & 255) === 0) checkDeadline();
      const begin = frameFrom[i];
      const end = frameFrom[i + 1];
      frameFrom[keptFrames] = keptPairs;
      if (end - begin < k) continue;
      const cells: number[] = [];
      for (let p = begin; p < end; p++) {
        const y = pairWhite[p];
        const g = pairGrey[p];
        if (!open[y] || !open[g] || !free[y] || !free[g]) continue;
        const ok = cover(y) && cover(g);
        uncover(0);
        if (!ok) continue;
        waiting[y] = g;
        cells.push(y);
      }
      if (cells.length >= k) {
        for (const s of cells) {
          if (waiting[s] < 0) continue;
          const piece = [s];
          image[s] = waiting[s];
          waiting[s] = -1;
          for (let j = 0; j < piece.length; j++) {
            for (const z of near[piece[j]]) {
              if (waiting[z] < 0) continue;
              image[z] = waiting[z];
              waiting[z] = -1;
              piece.push(z);
            }
          }
          if (piece.length >= k) {
            const t = ++stamp;
            for (const y of piece) mark[image[y]] = t;
            if (piece.some((y) => near[y].some((z) => mark[z] === t))) {
              for (const y of piece) {
                pairWhite[keptPairs] = y;
                pairGrey[keptPairs++] = image[y];
              }
              visit(piece);
            }
          }
          for (const y of piece) image[y] = -1;
        }
      }
      for (const y of cells) waiting[y] = -1;
      if (keptPairs > frameFrom[keptFrames]) keptFrames++;
    }
    frames = keptFrames;
    frameFrom[frames] = keptPairs;
  };

  /** Every room of k + k cells inside a piece, from its first white cell. */
  const listPiece = (piece: number[]) => {
    const order = piece.slice().sort((a, b) => a - b);
    const mates = order.map((y) => image[y]);
    order.forEach((x, i) => {
      if (order.length - i < k) return;
      const region = [x];
      dist[x] = 0;
      for (let j = 0; j < region.length; j++) {
        for (const z of near[region[j]]) {
          if (image[z] >= 0 && dist[z] < 0) {
            dist[z] = 0;
            region.push(z);
          }
        }
      }
      // Only x's part of what is left of the piece.
      roomsThrough(x, region);
      for (const y of region) dist[y] = -1;
      image[x] = -1;
    });
    order.forEach((y, i) => (image[y] = mates[i]));
  };

  const reached = new Uint8Array(n);
  for (k = 1; ; k++) {
    // Close the cells that no room of this size or more can take, until none is left.
    for (;;) {
      buildMasks();
      reached.fill(0);
      pieces((piece) => {
        for (const y of piece) reached[y] = reached[image[y]] = 1;
      });
      let closed = 0;
      for (let x = 0; x < n; x++) {
        if (!free[x] || !open[x] || clue[x] || reached[x]) continue;
        open[x] = 0;
        dirty[x] = 1;
        closed++;
      }
      if (!closed) break;
      settle();
      if (dead) return none;
    }

    // With space for only one more unlisted room, it takes every cell that has no room.
    const space = [0, 0];
    const needed = [0, 0];
    for (let x = 0; x < n; x++) {
      if (!free[x] || !open[x] || clue[x]) continue;
      space[colour[x]]++;
      if (count[x] === 0) needed[colour[x]]++;
    }
    if (space[0] + space[1] === 0) break;
    const need = Math.max(needed[0], needed[1]);
    if (Math.min(space[0], space[1]) < 2 * k && need > k) {
      k = need - 1;
      continue;
    }
    pieces(listPiece);
  }
  settle();
  if (dead) return none;

  // --- 3. The rest: exact cover ------------------------------------------------------

  const solver = new SatSolver();
  const lits = new Map<number, number>();
  for (let i = 0; i < rooms.length; i++) if (listed(i)) lits.set(i, lit(solver.newVars(1)));
  let ok = true;
  const add = (clause: number[]) => {
    ok = ok && solver.addClause(clause);
  };
  // One variable per pair of neighbours, "same room". Two rooms that share a cell differ
  // on some pair, so agreeing with the chosen rooms' pairs keeps them apart.
  const pairs = new Map<number, number>();
  const together = (x: number, y: number) => {
    const key = Math.min(x, y) * n + Math.max(x, y);
    let v = pairs.get(key);
    if (v === undefined) pairs.set(key, (v = lit(solver.newVars(1))));
    return v;
  };
  for (const [i, chosen] of lits) {
    const s = ++stamp;
    for (const y of rooms[i]) mark[y] = s;
    for (const y of rooms[i]) {
      for (const z of near[y]) {
        if (!free[z]) continue;
        if (mark[z] !== s) add([chosen ^ 1, together(y, z) ^ 1]);
        else if (y < z) add([chosen ^ 1, together(y, z)]);
      }
    }
  }
  for (let x = 0; x < n; x++) if (free[x]) add(live(x).map((i) => lits.get(i)!));

  let answer: number[] | null = null;
  while (ok) {
    checkDeadline();
    if (!solver.solve(deadline)) break;
    if (answer) return { verdict: "multiple", owner: null };
    answer = [...lits.keys()].filter((i) => solver.value(lits.get(i)! >> 1));
    // Another answer drops one of these rooms.
    add(answer.map((i) => lits.get(i)! ^ 1));
  }
  if (!answer) return none;
  for (const i of answer) {
    for (const x of rooms[i]) owner[x] = placed;
    placed++;
  }
  return { verdict: "unique", owner };
}
