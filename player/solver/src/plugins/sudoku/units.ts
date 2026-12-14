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
  /** Per cell, its pair relations (signs, joints, apart pairs) with the cell across. */
  relations?: Relation[][];
}

/**
 * How a cell's digit must relate to the digit across a pair: "smaller" / "larger" across
 * an inequality sign (this cell is the smaller / larger), "adjacent" across a joint
 * (they differ by 1), "apart" across an unjoined joint-sudoku pair (they don't).
 */
export type RelationKind = "smaller" | "larger" | "adjacent" | "apart";

/** One side of a pair relation: the cell across it and how this cell's digit relates. */
export interface Relation {
  other: number;
  kind: RelationKind;
}

function addRelations(geo: Geometry, extra: [number, number, RelationKind, RelationKind][]): Relation[][] {
  const relations: Relation[][] = Array.from({ length: geo.size }, (_, id) => (geo.relations?.[id] ?? []).slice());
  for (const [a, b, ka, kb] of extra) {
    relations[a].push({ other: b, kind: ka });
    relations[b].push({ other: a, kind: kb });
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

/** Does digit `v` in a cell fit digit `w` across a relation of `kind`? */
export function relationFits(v: number, w: number, kind: RelationKind): boolean {
  switch (kind) {
    case "smaller":
      return v < w;
    case "larger":
      return v > w;
    case "adjacent":
      return Math.abs(v - w) === 1;
    case "apart":
      return Math.abs(v - w) !== 1;
  }
}

/**
 * The digits (bit mask, bit v = digit v) the cell across a relation may still hold when
 * this cell's candidates are `m` (bits 1..digits): those that fit at least one of them.
 */
export function relationKeep(m: number, kind: RelationKind): number {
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
        if (rel.every(({ other, kind }) => values[other] === 0 || relationFits(d, values[other], kind))) legal.push(d);
      }
      return legal;
    });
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
