import { SearchBudget, SearchBudgetExceeded } from "../../drivers";
import { Branch, ConstraintModel } from "../../types";

/**
 * Canonical Double Choco representation, mirroring the frontend `DoubleChocoCanon`:
 * rows x cols of [colour, clue], colour 0 white / 1 grey, clue 0 none / N the number of
 * cells of that colour in the cell's room.
 */
export interface DoubleChocoCanon {
  cells: [number, number][][];
}

/** The answer shape: thick borders, h (rows-1) x cols and v rows x (cols-1). */
export interface DoubleChocoSolution {
  grids: { h: number[][]; v: number[][] };
}

const FREE = -1;
/** A free cell outside the area being solved (see `restrict`). */
const BLOCKED = -2;

/** The first step budget for one cell's room enumeration (see `selectBranch`). */
const ENUM_STEPS = 1_000_000;

interface Spec {
  rows: number;
  cols: number;
  cellCount: number;
  colour: Uint8Array;
  clue: Int32Array;
  neighbours: number[][];
  /** The search budget's deadline, checked inside long room enumerations too. */
  deadline?: number;
}

function buildSpec(canon: DoubleChocoCanon): Spec {
  const cells = canon.cells ?? [];
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const cellCount = rows * cols;
  const colour = new Uint8Array(cellCount);
  const clue = new Int32Array(cellCount);
  const neighbours: number[][] = Array.from({ length: cellCount }, () => []);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = r * cols + c;
      const cell = cells[r]?.[c];
      colour[x] = cell?.[0] === 1 ? 1 : 0;
      clue[x] = Math.max(0, Math.floor(Number(cell?.[1]) || 0));
      if (r > 0) neighbours[x].push(x - cols);
      if (c > 0) neighbours[x].push(x - 1);
      if (c + 1 < cols) neighbours[x].push(x + 1);
      if (r + 1 < rows) neighbours[x].push(x + cols);
    }
  }
  return { rows, cols, cellCount, colour, clue, neighbours };
}

/** The eight rotations / reflections of a point (dr, dc). */
const TRANSFORMS: ((r: number, c: number) => [number, number])[] = [
  (r, c) => [r, c],
  (r, c) => [c, -r],
  (r, c) => [-r, -c],
  (r, c) => [-c, r],
  (r, c) => [r, -c],
  (r, c) => [-c, -r],
  (r, c) => [-r, c],
  (r, c) => [c, r],
];

/**
 * A clue cell's candidate rooms, with the rooms through each cell indexed so a placed room
 * removes just the rooms it overlaps. Shared between a node and its children until one of
 * them loses a room (then that one copies the alive flags).
 */
class RoomList {
  private constructor(
    private readonly rooms: Int32Array[],
    private readonly byCell: Map<number, Int32Array>,
    private readonly alive: Uint8Array,
    readonly count: number,
  ) {}

  static of(rooms: Int32Array[]): RoomList {
    const index = new Map<number, number[]>();
    rooms.forEach((room, i) => {
      for (const y of room) {
        let list = index.get(y);
        if (!list) index.set(y, (list = []));
        list.push(i);
      }
    });
    const byCell = new Map<number, Int32Array>();
    for (const [y, list] of index) byCell.set(y, Int32Array.from(list));
    return new RoomList(rooms, byCell, new Uint8Array(rooms.length).fill(1), rooms.length);
  }

  /** This list without the rooms that overlap `cells` (itself when none do). */
  without(cells: Int32Array): RoomList {
    let alive: Uint8Array | null = null;
    let count = this.count;
    for (const y of cells) {
      const ids = this.byCell.get(y);
      if (!ids) continue;
      for (const i of ids) {
        if (!(alive ?? this.alive)[i]) continue;
        alive ??= this.alive.slice();
        alive[i] = 0;
        count--;
      }
    }
    return alive ? new RoomList(this.rooms, this.byCell, alive, count) : this;
  }

  live(): Int32Array[] {
    return this.rooms.filter((_, i) => this.alive[i]);
  }

  /** This list without the one room `room` (a list entry). */
  drop(room: Int32Array): RoomList {
    const i = this.rooms.indexOf(room);
    if (i < 0 || !this.alive[i]) return this;
    const alive = this.alive.slice();
    alive[i] = 0;
    return new RoomList(this.rooms, this.byCell, alive, this.count - 1);
  }
}

/**
 * Native solver for Double Choco (puzzle type 4). The variables are rooms: a branch picks
 * the room of one cell from every room it could still belong to, and a room is a
 * connected half of the cell's colour plus a congruent (rotated / reflected) half of the
 * other colour next to it, with every clue in it equal to the half size.
 *
 * Each free clue cell keeps its list of candidate rooms (bounded by the clue), enumerated
 * once and then inherited, minus the rooms that overlap a placed one. A list too costly to
 * enumerate yet (a big clue in a big area of one colour) waits until the board around it
 * fills in. The first free cell in reading order also gets a list, of rooms after it.
 *
 * Propagation to a fixpoint: every connected area of free cells must hold as many white as
 * grey cells (rooms are balanced and never cross a placed room) and at least N cells of
 * each colour for a clue N in it; an area of one white and one grey cell is a room; a
 * list with one room places it and an empty list is a contradiction. The branch cell is
 * the one with the shortest list.
 */
export class DoubleChocoModel implements ConstraintModel<DoubleChocoSolution> {
  /** Candidate rooms behind the last `selectBranch`, by branch value. */
  private pending: { id: number; rooms: Int32Array[] } | null = null;
  /** Flood-fill marks for `leavesBalanced`, stamped per call. */
  private scratch: Uint32Array | null = null;
  private stampCount = 0;

  private constructor(
    private readonly spec: Spec,
    private readonly owner: Int32Array,
    private roomCount: number,
    private readonly dead: boolean,
    /** Per clue cell, its candidate rooms, or null while not enumerated. */
    private readonly cands: (RoomList | null)[],
  ) {}

  static fromCanon(canon: DoubleChocoCanon, budget?: SearchBudget): DoubleChocoModel {
    const spec = buildSpec(canon);
    spec.deadline = budget?.deadline;
    const m = new DoubleChocoModel(spec, new Int32Array(spec.cellCount).fill(FREE), 0, spec.cellCount === 0, new Array(spec.cellCount).fill(null));
    return m.dead ? m : m.propagate();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    if (this.dead) return false;
    for (let x = 0; x < this.spec.cellCount; x++) if (this.owner[x] === FREE) return false;
    return true;
  }

  selectBranch(): Branch | null {
    const { spec, owner, cands } = this;
    const first = this.firstFree();
    if (first < 0) return null;
    let bestId = -1;
    let bestList: RoomList | null = null;
    for (let x = 0; x < spec.cellCount; x++) {
      const list = cands[x];
      if (owner[x] === FREE && list && (bestList === null || list.count < bestList.count)) {
        bestList = list;
        bestId = x;
      }
    }
    let best: Int32Array[] | null = bestList ? bestList.live() : null;
    // The first free cell, or the unlisted clue cells, with a budget that grows tenfold
    // until one of them fits it, when no list is known yet.
    for (let steps = ENUM_STEPS; ; steps *= 10) {
      const rooms = this.roomsOf(first, true, best ? best.length - 1 : Infinity, best ? ENUM_STEPS : steps);
      if (rooms && (best === null || rooms.length < best.length)) {
        best = rooms;
        bestId = first;
      }
      if (best !== null) break;
      for (let x = 0; x < spec.cellCount && best === null; x++) {
        if (owner[x] !== FREE || spec.clue[x] === 0) continue;
        const list = this.roomsOf(x, false, Infinity, steps);
        if (list) {
          best = list;
          bestId = x;
        }
      }
      if (best !== null) break;
    }
    this.pending = { id: bestId, rooms: best };
    return { id: bestId, candidates: best.map((_, i) => i) };
  }

  assign(id: number, value: number): ConstraintModel<DoubleChocoSolution> {
    if (this.pending?.id !== id) {
      const first = this.firstFree();
      this.pending = { id, rooms: this.cands[id]?.live() ?? this.roomsOf(id, id === first, Infinity, Infinity)! };
    }
    const room = this.pending.rooms[value];
    if (!room) return this.toDead();
    const child = this.copy();
    if (!child.apply(room)) return this.toDead();
    return child.propagate();
  }

  solution(): DoubleChocoSolution {
    return this.solutionFor(this.owner);
  }

  /** The borders of a full room assignment (`owner`: room id per cell). */
  solutionFor(o: Int32Array): DoubleChocoSolution {
    const { rows, cols } = this.spec;
    return {
      grids: {
        h: Array.from({ length: rows - 1 }, (_, r) => Array.from({ length: cols }, (_, c) => (o[r * cols + c] !== o[(r + 1) * cols + c] ? 1 : 0))),
        v: Array.from({ length: rows }, (_, r) => Array.from({ length: cols - 1 }, (_, c) => (o[r * cols + c] !== o[r * cols + c + 1] ? 1 : 0))),
      },
    };
  }

  /**
   * Failed-room probing: place each candidate room of every clue cell with at most
   * `maxRooms` left, and drop the rooms whose placement propagates to a contradiction; a
   * cell left with one room places it. Repeats until nothing changes.
   */
  probe(maxRooms: number): DoubleChocoModel {
    let m: DoubleChocoModel = this;
    for (let changed = true; changed && !m.dead; ) {
      changed = false;
      for (let x = 0; x < m.spec.cellCount && !m.dead; x++) {
        const list = m.cands[x];
        if (m.owner[x] !== FREE || !list || list.count > maxRooms) continue;
        for (const room of list.live()) {
          m.checkDeadline();
          const child = m.copy();
          if (child.apply(room) && !child.propagate().dead) continue;
          const next = m.copy();
          next.cands[x] = next.cands[x]!.drop(room);
          m = next.propagate();
          changed = true;
          if (m.dead || m.owner[x] !== FREE) break;
        }
      }
    }
    return m;
  }

  /** The room id per cell; free cells are -1. */
  owners(): Int32Array {
    return this.owner;
  }

  /** The connected areas of free cells. */
  freeAreas(): number[][] {
    const { owner } = this;
    const { cellCount, neighbours } = this.spec;
    const seen = new Uint8Array(cellCount);
    const areas: number[][] = [];
    for (let s = 0; s < cellCount; s++) {
      if (owner[s] !== FREE || seen[s]) continue;
      const area = [s];
      seen[s] = 1;
      for (let i = 0; i < area.length; i++) {
        for (const y of neighbours[area[i]]) {
          if (owner[y] === FREE && !seen[y]) {
            seen[y] = 1;
            area.push(y);
          }
        }
      }
      areas.push(area);
    }
    return areas;
  }

  /**
   * This board with only `area` left to fill: the other free cells are blocked. Rooms never
   * cross placed rooms, so each area is solved on its own.
   */
  restrict(area: number[]): DoubleChocoModel {
    const owner = Int32Array.from(this.owner);
    const cands = this.cands.slice();
    const keep = new Uint8Array(owner.length);
    for (const x of area) keep[x] = 1;
    for (let x = 0; x < owner.length; x++) {
      if (owner[x] === FREE && !keep[x]) {
        owner[x] = BLOCKED;
        cands[x] = null;
      }
    }
    return new DoubleChocoModel(this.spec, owner, this.roomCount, false, cands).propagate();
  }

  /**
   * Every room that can still be placed on this board, each listed once (from its first
   * cell), for the exact cover in cover.ts. Complete: a room is left out only when it
   * takes a placed cell or leaves a free area unbalanced, which no answer can do. Null
   * once there are more than `maxRooms`; throws past the deadline.
   */
  allRooms(maxRooms: number): Int32Array[] | null {
    const out: Int32Array[] = [];
    for (let x = 0; x < this.spec.cellCount; x++) {
      if (this.owner[x] !== FREE) continue;
      const rooms = this.roomsOf(x, true, maxRooms - out.length, Infinity)!;
      if (out.length + rooms.length > maxRooms) return null;
      for (const room of rooms) out.push(room);
    }
    return out;
  }

  /** Update the deadline checked inside propagation and room enumerations. */
  setDeadline(deadline: number | undefined): void {
    this.spec.deadline = deadline;
  }

  /** Throw once the search budget's deadline has passed. */
  private checkDeadline(): void {
    const d = this.spec.deadline;
    if (d !== undefined && Date.now() >= d) throw new SearchBudgetExceeded(0);
  }

  private firstFree(): number {
    for (let x = 0; x < this.spec.cellCount; x++) if (this.owner[x] === FREE) return x;
    return -1;
  }

  private copy(): DoubleChocoModel {
    return new DoubleChocoModel(this.spec, Int32Array.from(this.owner), this.roomCount, false, this.cands.slice());
  }

  private toDead(): DoubleChocoModel {
    return new DoubleChocoModel(this.spec, this.owner, this.roomCount, true, this.cands);
  }

  /**
   * Place `room` (mutating this copy) and drop the rooms that overlap it from every list.
   * False when a cell is already taken.
   */
  private apply(room: Int32Array): boolean {
    const { owner, cands } = this;
    for (const x of room) {
      if (owner[x] !== FREE) return false;
      owner[x] = this.roomCount;
    }
    this.roomCount++;
    for (let x = 0; x < cands.length; x++) {
      const list = cands[x];
      if (list) cands[x] = owner[x] === FREE ? list.without(room) : null;
    }
    return true;
  }

  /** Run the rules to a fixpoint on this copy. */
  private propagate(): DoubleChocoModel {
    const { spec, owner, cands } = this;
    const { cellCount, colour, clue, neighbours } = spec;
    for (;;) {
      this.checkDeadline();
      // Areas of free cells: balanced, big enough for their clues; two-cell areas are rooms.
      let forced: Int32Array | null = null;
      const seen = new Uint8Array(cellCount);
      const stack: number[] = [];
      for (let s = 0; s < cellCount; s++) {
        if (owner[s] !== FREE || seen[s]) continue;
        const area: number[] = [];
        let grey = 0;
        let maxClue = 0;
        seen[s] = 1;
        stack.push(s);
        while (stack.length) {
          const x = stack.pop()!;
          area.push(x);
          grey += colour[x];
          if (clue[x] > maxClue) maxClue = clue[x];
          for (const y of neighbours[x]) {
            if (owner[y] === FREE && !seen[y]) {
              seen[y] = 1;
              stack.push(y);
            }
          }
        }
        const white = area.length - grey;
        if (white !== grey || maxClue > white) return this.toDead();
        if (area.length === 2 && !forced) forced = Int32Array.from(area);
      }
      // Clue cells: enumerate the lists that fit the budget; one room left is placed.
      for (let x = 0; x < cellCount && !forced; x++) {
        if (owner[x] !== FREE || clue[x] === 0) continue;
        if (!cands[x]) {
          const rooms = this.roomsOf(x, false, Infinity, ENUM_STEPS);
          if (rooms) cands[x] = RoomList.of(rooms);
        }
        const list = cands[x];
        if (!list) continue;
        if (list.count === 0) return this.toDead();
        if (list.count === 1) forced = list.live()[0];
      }
      if (!forced) {
        const first = this.firstFree();
        if (first < 0) return this;
        const rooms = this.roomsOf(first, true, 1, ENUM_STEPS);
        if (rooms && rooms.length === 0) return this.toDead();
        if (rooms && rooms.length === 1) forced = rooms[0];
      }
      if (!forced) return this;
      if (!this.apply(forced)) return this.toDead();
    }
  }


  /**
   * Would the free areas next to `room` stay balanced (as many white as grey cells, and
   * at least N of each for a clue N) once it is placed?
   */
  private leavesBalanced(room: Int32Array): boolean {
    this.checkDeadline();
    const { owner } = this;
    const { cellCount, colour, clue, neighbours } = this.spec;
    const mark = (this.scratch ??= new Uint32Array(cellCount));
    const stamp = ++this.stampCount;
    for (const x of room) mark[x] = stamp;
    const stack: number[] = [];
    for (const x of room) {
      for (const s of neighbours[x]) {
        if (owner[s] !== FREE || mark[s] === stamp) continue;
        mark[s] = stamp;
        stack.push(s);
        let white = 0;
        let grey = 0;
        let maxClue = 0;
        while (stack.length) {
          const y = stack.pop()!;
          if (colour[y]) grey++;
          else white++;
          if (clue[y] > maxClue) maxClue = clue[y];
          for (const z of neighbours[y]) {
            if (owner[z] === FREE && mark[z] !== stamp) {
              mark[z] = stamp;
              stack.push(z);
            }
          }
        }
        if (white !== grey || maxClue > white) return false;
      }
    }
    return true;
  }

  /**
   * Every room cell `x` could still belong to, or a partial list once there are more than
   * `cap`. `ordered`: x is the first free cell, so the room holds no cell before it.
   * Null once the enumeration takes more than `maxSteps` steps.
   *
   * The two halves grow in lockstep: for each rotation / reflection T and each cell x'
   * that could be x's image in the other half, a cell y joins x's half only together with
   * its image T(y - x) + x', and both must be free, of the right colour and clue-compatible.
   */
  private roomsOf(x: number, ordered: boolean, cap: number, maxSteps: number): Int32Array[] | null {
    const { spec, owner } = this;
    const { rows, cols, colour, clue, neighbours, cellCount } = spec;
    const c = colour[x];
    const ok = (y: number) => owner[y] === FREE && (!ordered || y >= x);

    // The bound on the half size: the free area's cells of each colour, and x's clue.
    let limit = clue[x] || Infinity;
    const area: number[] = [];
    {
      const seen = new Uint8Array(cellCount);
      const stack = [x];
      seen[x] = 1;
      let same = 0;
      while (stack.length) {
        const y = stack.pop()!;
        area.push(y);
        if (colour[y] === c) same++;
        for (const z of neighbours[y]) {
          if (!seen[z] && ok(z)) {
            seen[z] = 1;
            stack.push(z);
          }
        }
      }
      limit = Math.min(limit, same, area.length - same);
    }

    const out: Int32Array[] = [];
    const keys = new Set<string>();
    const xr = Math.floor(x / cols);
    const xc = x % cols;
    const half: number[] = [x];
    const mate: number[] = [];
    const inMate = new Uint8Array(cellCount);
    const marked = new Uint8Array(cellCount);
    let steps = 0;
    let gaveUp = false;
    let image: (y: number) => number = () => -1;

    /** A valid image cell for size `fixed` (0: not fixed yet), or -1. */
    const imageOk = (y: number, fixed: number): number => {
      const p = image(y);
      if (p < 0 || colour[p] === c || !ok(p) || inMate[p]) return -1;
      if (clue[p] > 0 && ((fixed > 0 && clue[p] !== fixed) || clue[p] > limit)) return -1;
      return p;
    };

    const emit = () => {
      // The room must be connected: some cell of the half touches the mate.
      let touches = false;
      for (const y of half) {
        for (const z of neighbours[y]) if (inMate[z]) touches = true;
        if (touches) break;
      }
      if (!touches) return;
      const room = Int32Array.from([...half, ...mate]).sort();
      const key = room.join(",");
      if (keys.has(key)) return;
      keys.add(key);
      if (this.leavesBalanced(room)) out.push(room);
    };

    // Redelmeier enumeration of the connected halves through x, each cell with its image.
    const grow = (untried: number[], fixed: number) => {
      if (out.length > cap || gaveUp) return;
      if (++steps > maxSteps) {
        gaveUp = true;
        return;
      }
      if ((steps & 63) === 0) this.checkDeadline();
      const k = half.length;
      if (fixed === 0 || fixed === k) emit();
      if (k >= limit || (fixed > 0 && k >= fixed)) return;
      for (let i = 0; i < untried.length; i++) {
        const y = untried[i];
        if (clue[y] > 0 && ((fixed > 0 && clue[y] !== fixed) || clue[y] < k + 1 || clue[y] > limit)) continue;
        const f = fixed || clue[y];
        const p = imageOk(y, f);
        if (p < 0) continue;
        const added: number[] = [];
        for (const z of neighbours[y]) {
          if (!marked[z] && colour[z] === c && ok(z)) {
            marked[z] = 1;
            added.push(z);
          }
        }
        half.push(y);
        mate.push(p);
        inMate[p] = 1;
        grow(untried.slice(i + 1).concat(added), f || clue[p]);
        half.pop();
        mate.pop();
        inMate[p] = 0;
        for (const z of added) marked[z] = 0;
        if (out.length > cap || gaveUp) return;
      }
    };

    for (const t of TRANSFORMS) {
      for (const x2 of area) {
        if (colour[x2] === c) continue;
        this.checkDeadline();
        const r2 = Math.floor(x2 / cols);
        const c2 = x2 % cols;
        // The halves touch, so x' lies within 2 * limit - 1 steps of x.
        if (Math.abs(r2 - xr) + Math.abs(c2 - xc) > 2 * limit - 1) continue;
        image = (y) => {
          const [dr, dc] = t(Math.floor(y / cols) - xr, (y % cols) - xc);
          const r = r2 + dr;
          const q = c2 + dc;
          return r < 0 || q < 0 || r >= rows || q >= cols ? -1 : r * cols + q;
        };
        const fixed = clue[x];
        if (imageOk(x, fixed) < 0) continue;
        const f = fixed || clue[x2];
        mate.push(x2);
        inMate[x2] = 1;
        marked[x] = 1;
        const start: number[] = [];
        for (const z of neighbours[x]) {
          if (colour[z] === c && ok(z)) {
            marked[z] = 1;
            start.push(z);
          }
        }
        grow(start, f);
        for (const z of start) marked[z] = 0;
        marked[x] = 0;
        mate.pop();
        inMate[x2] = 0;
        if (out.length > cap || gaveUp) return gaveUp ? null : out;
      }
    }
    return out;
  }
}
