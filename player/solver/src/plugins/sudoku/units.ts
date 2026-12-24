/**
 * The shape the sudoku-family hint ladder reasons over: cells, and units (rows, columns,
 * boxes) whose cells must hold different digits. Plain sudoku is one NxN instance
 * (9x9 by default, up to 30x30); a
 * combo sudoku is several 9x9 boards whose shared rooms are one box unit and whose
 * shared cells sit in every overlapping board's row and column.
 */
/** "diag": a main diagonal (diagonal sudoku); the ladder treats it as a line. */
export type UnitKind = "row" | "col" | "box" | "diag";

export interface Geometry {
  /** Number of cells; cell ids are 0..size-1. */
  size: number;
  /** Units in the order the ladder scans them. Each holds `digits` cell ids. */
  units: number[][];
  /** Digits run 1..digits (9 for a standard board, room width x height in general). */
  digits: number;
  kinds: UnitKind[];
  /** Per cell, the indices of the units containing it. */
  cellUnits: number[][];
  /** Per cell, every other cell sharing a unit with it. */
  peers: number[][];
  /** The client key of a cell, "col,row". */
  key(id: number): string;
  /** Human label for a cell, e.g. "R4C4". */
  cellLabel(id: number): string;
  /** Human label for a unit, e.g. "row 3" or "board 2 box 5". */
  unitLabel(u: number): string;
  /**
   * Inequality signs between cells (unequal sudoku), as [smaller, larger] pairs. Absent
   * on plain and combo sudoku. Set with {@link withSigns}.
   */
  less?: [number, number][];
  /**
   * Joints (joint sudoku): neighbour pairs that hold consecutive digits. Set with
   * {@link withJoints}, together with {@link apart}.
   */
  joints?: [number, number][];
  /** Neighbour pairs that may not hold consecutive digits (joint sudoku's unjoined pairs). */
  apart?: [number, number][];
  /**
   * Sums and differences between neighbours (calc sudoku), as [a, b, k]: the two digits
   * add up to k, or differ by k in either order. Set with {@link withArithmetic}.
   */
  sums?: [number, number, number][];
  diffs?: [number, number, number][];
  /** Per cell, its pair relations (signs, joints, apart pairs) with the cell across. */
  relations?: Relation[][];
  /**
   * Cages (framed sudoku): groups of cells whose digits add up to `sum`; and arrows
   * (arrow sudoku), whose sum is their circle's digit. Set with {@link withCages} /
   * {@link withArrows}, together with {@link cellCage}.
   */
  cages?: Cage[];
  /** Per cell, the index of its cage in {@link cages}, or -1. */
  cellCage?: number[];
}

/**
 * A sum cage: its cells (ascending ids) and their total. Digits may repeat inside a cage
 * unless two of its cells share a unit; `peer[i][j]` says cells i and j do.
 */
export interface Cage {
  cells: number[];
  sum: number;
  peer: boolean[][];
  /**
   * Arrow sudoku: `cells` is an arrow from its circle to its head, and the circle's digit
   * (cells[0]) is the sum of the other cells. `sum` is unused.
   */
  arrow?: boolean;
}

/**
 * How a cell's digit must relate to the digit across a pair: "smaller" / "larger" across
 * an inequality sign (this cell is the smaller / larger), "adjacent" across a joint
 * (they differ by 1), "apart" across an unjoined joint-sudoku pair (they don't), "sum"
 * / "diff" across a calc-sudoku number (the two add up to `k` / differ by `k`).
 */
export type RelationKind = "smaller" | "larger" | "adjacent" | "apart" | "sum" | "diff";

/** One side of a pair relation: the cell across it and how this cell's digit relates. */
export interface Relation {
  other: number;
  kind: RelationKind;
  /** The sum or difference ("sum" / "diff"); unused otherwise. */
  k?: number;
}

function addRelations(geo: Geometry, extra: [number, number, RelationKind, RelationKind, number?][]): Relation[][] {
  const relations: Relation[][] = Array.from({ length: geo.size }, (_, id) => (geo.relations?.[id] ?? []).slice());
  for (const [a, b, ka, kb, k] of extra) {
    relations[a].push(k === undefined ? { other: b, kind: ka } : { other: b, kind: ka, k });
    relations[b].push(k === undefined ? { other: a, kind: kb } : { other: a, kind: kb, k });
  }
  return relations;
}

/** `geo` with inequality signs: each [a, b] pair says cell a holds a smaller digit than b. */
export function withSigns(geo: Geometry, less: [number, number][]): Geometry {
  const relations = addRelations(
    geo,
    less.map(([a, b]) => [a, b, "smaller", "larger"])
  );
  return { ...geo, less, relations };
}

/**
 * `geo` with joint sudoku's pairs: each `joints` pair holds consecutive digits, each
 * `apart` pair doesn't.
 */
export function withJoints(geo: Geometry, joints: [number, number][], apart: [number, number][]): Geometry {
  const relations = addRelations(geo, [
    ...joints.map(([a, b]): [number, number, RelationKind, RelationKind] => [a, b, "adjacent", "adjacent"]),
    ...apart.map(([a, b]): [number, number, RelationKind, RelationKind] => [a, b, "apart", "apart"]),
  ]);
  return { ...geo, joints, apart, relations };
}

/**
 * `geo` with calc sudoku's numbers: each `sums` [a, b, k] says the two cells add up to k,
 * each `diffs` [a, b, k] that they differ by k (either order).
 */
export function withArithmetic(geo: Geometry, sums: [number, number, number][], diffs: [number, number, number][]): Geometry {
  const relations = addRelations(geo, [
    ...sums.map(([a, b, k]): [number, number, RelationKind, RelationKind, number] => [a, b, "sum", "sum", k]),
    ...diffs.map(([a, b, k]): [number, number, RelationKind, RelationKind, number] => [a, b, "diff", "diff", k]),
  ]);
  return { ...geo, sums, diffs, relations };
}

/** `geo` with sum cages: each `[cells, sum]` says the cells' digits add up to `sum`. */
export function withCages(geo: Geometry, cages: { cells: number[]; sum: number }[]): Geometry {
  const cellCage = new Array<number>(geo.size).fill(-1);
  const peerSets = geo.peers.map((p) => new Set(p));
  const full: Cage[] = cages.map(({ cells, sum }, k) => {
    const sorted = cells.slice().sort((a, b) => a - b);
    for (const id of sorted) cellCage[id] = k;
    return { cells: sorted, sum, peer: sorted.map((a) => sorted.map((b) => a !== b && peerSets[a].has(b))) };
  });
  return { ...geo, cages: full, cellCage };
}

/** `geo` with arrows (cell ids, circle first): each circle's digit is the sum of the rest. */
export function withArrows(geo: Geometry, arrows: number[][]): Geometry {
  const cellCage = new Array<number>(geo.size).fill(-1);
  const peerSets = geo.peers.map((p) => new Set(p));
  const cages: Cage[] = arrows.map((cells, k) => {
    for (const id of cells) cellCage[id] = k;
    return { cells, sum: 0, arrow: true, peer: cells.map((a) => cells.map((b) => a !== b && peerSets[a].has(b))) };
  });
  return { ...geo, cages, cellCage };
}

/**
 * The digits each cage cell can still take in some completion of the cage: per cell, a
 * mask (bit v = digit v) of the digits used by any assignment from `dom` (each cell's
 * candidate mask) that adds up to the sum (on an arrow, to the circle's digit), with
 * different digits in cells that share a unit. Null when no assignment fits.
 */
export function cageSupport(cage: Cage, dom: number[]): number[] | null {
  const masks = cage.cells.map((id) => dom[id]);
  if (!cage.arrow) return sumSupport(masks, cage.peer, cage.sum);
  // An arrow: every digit the circle can hold is a sum the rest may reach.
  const peer = cage.peer.slice(1).map((row) => row.slice(1));
  const support = new Array<number>(masks.length).fill(0);
  for (let m = masks[0]; m !== 0; m &= m - 1) {
    const b = m & -m;
    const rest = masks.slice(1).map((mask, i) => (cage.peer[0][i + 1] ? mask & ~b : mask));
    const fit = sumSupport(rest, peer, 31 - Math.clz32(b));
    if (!fit) continue;
    support[0] |= b;
    fit.forEach((f, i) => (support[i + 1] |= f));
  }
  return support[0] === 0 ? null : support;
}

/** {@link cageSupport} on plain masks: the digits used by assignments adding up to `sum`. */
function sumSupport(masks: number[], peer: boolean[][], sum: number): number[] | null {
  const k = masks.length;
  const chosen = new Array<number>(k).fill(0);
  // Fill the cells other than `fixed` in order; true once one assignment fits.
  const fill = (fixed: number, i: number, left: number): boolean => {
    if (i === fixed) return fill(fixed, i + 1, left);
    if (i === k) return left === 0;
    for (let m = masks[i]; m !== 0; m &= m - 1) {
      const w = 31 - Math.clz32(m & -m);
      if (w > left) break;
      let clash = false;
      for (let j = 0; j < k && !clash; j++) {
        if ((j < i || j === fixed) && j !== i && chosen[j] === w && peer[i][j]) clash = true;
      }
      if (clash) continue;
      chosen[i] = w;
      if (fill(fixed, i + 1, left - w)) return true;
    }
    return false;
  };
  const support = new Array<number>(k).fill(0);
  for (let i = 0; i < k; i++) {
    for (let m = masks[i]; m !== 0; m &= m - 1) {
      const v = 31 - Math.clz32(m & -m);
      chosen.fill(0);
      chosen[i] = v;
      if (fill(i, 0, sum - v)) support[i] |= 1 << v;
    }
    if (support[i] === 0) return null;
  }
  return support;
}

/** Does digit `v` in a cell fit digit `w` across a relation of `kind` (with its `k`)? */
export function relationFits(v: number, w: number, kind: RelationKind, k = 0): boolean {
  switch (kind) {
    case "smaller":
      return v < w;
    case "larger":
      return v > w;
    case "adjacent":
      return Math.abs(v - w) === 1;
    case "apart":
      return Math.abs(v - w) !== 1;
    case "sum":
      return v + w === k;
    case "diff":
      return Math.abs(v - w) === k;
  }
}

/**
 * The digits (bit mask, bit v = digit v) the cell across a relation may still hold when
 * this cell's candidates are `m` (bits 1..digits): those that fit at least one of them.
 * `k` is a "sum" / "diff" relation's number.
 */
export function relationKeep(m: number, kind: RelationKind, k = 0): number {
  switch (kind) {
    case "smaller": // other > min(this)
      return ~((m & -m) * 2 - 1);
    case "larger": // other < max(this)
      return (1 << (31 - Math.clz32(m))) - 1;
    case "adjacent":
      return (m << 1) | (m >>> 1);
    case "apart": {
      // Ruled out only where every candidate here is next to it.
      let near = ~0;
      for (let rest = m; rest !== 0; rest &= rest - 1) {
        const b = rest & -rest;
        near &= (b << 1) | (b >>> 1);
      }
      return m === 0 ? ~0 : ~near;
    }
    case "sum": {
      let keep = 0;
      for (let rest = m; rest !== 0; rest &= rest - 1) {
        const v = 31 - Math.clz32(rest & -rest);
        if (k - v >= 1 && k - v <= 30) keep |= 1 << (k - v);
      }
      return keep;
    }
    case "diff":
      return ((m << k) | (m >>> k)) & ~1;
  }
}

/** Fill in `cellUnits` and `peers` from units. */
export function geometry(
  size: number,
  units: number[][],
  kinds: UnitKind[],
  key: (id: number) => string,
  cellLabel: (id: number) => string,
  unitLabel: (u: number) => string
): Geometry {
  const cellUnits: number[][] = Array.from({ length: size }, () => []);
  const peerSets = Array.from({ length: size }, () => new Set<number>());
  units.forEach((unit, u) => {
    for (const id of unit) {
      cellUnits[id].push(u);
      for (const other of unit) if (other !== id) peerSets[id].add(other);
    }
  });
  const digits = units[0]?.length ?? 9;
  return { size, units, digits, kinds, cellUnits, peers: peerSets.map((s) => [...s]), key, cellLabel, unitLabel };
}

/**
 * A read-only candidate board: each cell's digit (0 = empty) and, for each empty cell,
 * the digits its peers leave legal (and, with signs, that fit every filled neighbour
 * across a sign). Reasons from committed digits only; the player's pencil marks are
 * ignored.
 */
export class UnitBoard {
  constructor(
    readonly geo: Geometry,
    /** values[id] = 1..digits for a filled cell, 0 for empty. */
    readonly values: number[],
    /** candidates[id] = sorted legal digits for an empty cell; [] for a filled cell. */
    readonly candidates: number[][]
  ) {}

  static build(geo: Geometry, values: number[]): UnitBoard {
    const candidates = values.map((v, id) => {
      if (v !== 0) return [];
      const taken = new Set<number>();
      for (const peer of geo.peers[id]) if (values[peer] !== 0) taken.add(values[peer]);
      const legal: number[] = [];
      for (let d = 1; d <= geo.digits; d++) {
        if (taken.has(d)) continue;
        const rel = geo.relations?.[id] ?? [];
        if (rel.every(({ other, kind, k }) => values[other] === 0 || relationFits(d, values[other], kind, k))) legal.push(d);
      }
      return legal;
    });
    // Cages and arrows: keep only digits that some completion uses (the filled cells
    // count as fixed digits).
    for (const cage of geo.cages ?? []) {
      const dom: number[] = [];
      for (const id of cage.cells) {
        dom[id] = values[id] !== 0 ? 1 << values[id] : candidates[id].reduce((m, d) => m | (1 << d), 0);
      }
      const support = cageSupport(cage, dom);
      if (!support) continue; // a broken cage: the board already conflicts
      cage.cells.forEach((id, i) => {
        if (values[id] === 0) candidates[id] = candidates[id].filter((d) => support[i] & (1 << d));
      });
    }
    return new UnitBoard(geo, values, candidates);
  }

  isEmpty(id: number): boolean {
    return this.values[id] === 0;
  }

  /** A copy with `eliminations` struck from the candidates (values unchanged). */
  withEliminations(eliminations: { cell: number; digits: number[] }[]): UnitBoard {
    const candidates = this.candidates.map((c) => c.slice());
    for (const { cell, digits } of eliminations) {
      candidates[cell] = candidates[cell].filter((d) => !digits.includes(d));
    }
    return new UnitBoard(this.geo, this.values, candidates);
  }
}
