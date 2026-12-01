import { Branch, ConstraintModel } from "../../types";

/** Canonical Shakashaka: -1 white, 0-4 a numbered black cell, 5 a plain black cell. */
export interface ShakashakaCanon {
  cells: number[][];
}

/**
 * The answer's shape without dot marks: rows x cols, per white cell 0 (no triangle) or
 * the triangle by its right-angle corner (1 ◤, 2 ◥, 3 ◣, 4 ◢); black cells 0.
 */
export interface ShakashakaSolution {
  states: number[][];
}

/** A cell's value around a vertex: 0 empty, 1-4 a triangle, 5 black (or off the board). */
const BLACK = 5;
const ALL = 0b11111; // values 0-4 (bit v = value v)
const TRIANGLES = 0b11110;

// Edges a triangle covers (its right-angle corner's two edges): top, right, bottom, left.
const TOP = 1;
const RIGHT = 2;
const BOTTOM = 4;
const LEFT = 8;
const COVERS = [0, TOP | LEFT, TOP | RIGHT, BOTTOM | LEFT, BOTTOM | RIGHT];

/**
 * The cells around a vertex, counter-clockwise from the north-east one, and for each the
 * cell edges along the vertex's half-edges, in counter-clockwise order (the first is the
 * edge the cell's first 45° sector touches). V is the NE cell's bottom-left corner, the
 * NW cell's bottom-right, the SW cell's top-right and the SE cell's top-left.
 */
const QUADRANT_EDGES: [number, number][] = [
  [BOTTOM, LEFT], // NE: sectors along E (its bottom edge), then N (its left edge)
  [RIGHT, BOTTOM], // NW: along N (its right edge), then W (its bottom edge)
  [TOP, RIGHT], // SW: along W (its top edge), then S (its right edge)
  [LEFT, TOP], // SE: along S (its left edge), then E (its top edge)
];

/**
 * VALID[a + 6b + 36c + 216d]: whether NE = a, NW = b, SW = c, SE = d (each 0-5) is legal
 * at a vertex. Around a vertex lie eight 45° sectors, two per cell. A sector is black
 * when its cell is black or a triangle covers the cell edge it touches (at the triangle's
 * right-angle corner both, at the opposite corner neither, at a hypotenuse end the one
 * on the covered edge). Every white region is a polygon whose corners are grid vertices
 * (hypotenuses run corner to corner), so it is a rectangle exactly when each of its
 * corners is 90°: at every vertex each maximal run of white sectors spans 90° or 180°,
 * unless all eight are white. 45° and 135° are acute or obtuse corners; 225°-315° are
 * reflex, which also rules out holes and regions pinched round on themselves.
 */
const VALID: Uint8Array = (() => {
  const table = new Uint8Array(6 ** 4);
  const white = new Array<boolean>(8);
  for (let code = 0; code < table.length; code++) {
    const vals = [code % 6, Math.floor(code / 6) % 6, Math.floor(code / 36) % 6, Math.floor(code / 216)];
    for (let q = 0; q < 4; q++) {
      for (let s = 0; s < 2; s++) {
        const v = vals[q];
        white[2 * q + s] = v !== BLACK && (COVERS[v] & QUADRANT_EDGES[q][s]) === 0;
      }
    }
    const count = white.filter(Boolean).length;
    let ok = true;
    if (count > 0 && count < 8) {
      // Walk each run from a black sector.
      const start = white.indexOf(false);
      let run = 0;
      for (let i = 1; i <= 8 && ok; i++) {
        if (white[(start + i) % 8]) run++;
        else {
          if (run !== 0 && run !== 2 && run !== 4) ok = false;
          run = 0;
        }
      }
    }
    table[code] = ok ? 1 : 0;
  }
  return table;
})();

interface Vertex {
  /** White cells at this vertex and their quadrant (0 NE, 1 NW, 2 SW, 3 SE). */
  cells: number[];
  quads: number[];
  /** The table code of the black quadrants (5 x 6^q each); white ones add their value. */
  base: number;
}

interface Clue {
  target: number;
  cells: number[];
}

interface Spec {
  rows: number;
  cols: number;
  /** White cell ids are r * cols + c; `white[x]` marks them. */
  white: Uint8Array;
  vertices: Vertex[];
  clues: Clue[];
  cellVertices: number[][];
  cellClues: number[][];
}

const POW6 = [1, 6, 36, 216];

function buildSpec(canon: ShakashakaCanon): Spec {
  const rows = canon.cells.length;
  const cols = canon.cells[0]?.length ?? 0;
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= rows || c >= cols ? BLACK : canon.cells[r][c]);
  const white = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (at(r, c) === -1) white[r * cols + c] = 1;
  const cellVertices: number[][] = Array.from({ length: rows * cols }, () => []);
  const cellClues: number[][] = Array.from({ length: rows * cols }, () => []);

  const vertices: Vertex[] = [];
  for (let vr = 0; vr <= rows; vr++) {
    for (let vc = 0; vc <= cols; vc++) {
      // NE cell is (vr-1, vc), NW (vr-1, vc-1), SW (vr, vc-1), SE (vr, vc).
      const around: [number, number][] = [[vr - 1, vc], [vr - 1, vc - 1], [vr, vc - 1], [vr, vc]];
      const v: Vertex = { cells: [], quads: [], base: 0 };
      around.forEach(([r, c], q) => {
        if (at(r, c) === -1) {
          v.cells.push(r * cols + c);
          v.quads.push(q);
        } else v.base += BLACK * POW6[q];
      });
      if (v.cells.length === 0) continue;
      v.cells.forEach((x) => cellVertices[x].push(vertices.length));
      vertices.push(v);
    }
  }

  const clues: Clue[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const n = at(r, c);
      if (n < 0 || n > 4) continue;
      const cells = ([[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]] as const)
        .filter(([rr, cc]) => at(rr, cc) === -1)
        .map(([rr, cc]) => rr * cols + cc);
      cells.forEach((x) => cellClues[x].push(clues.length));
      clues.push({ target: n, cells });
    }
  }
  return { rows, cols, white, vertices, clues, cellVertices, cellClues };
}

const popcount = (m: number) => {
  let n = 0;
  for (; m; m &= m - 1) n++;
  return n;
};
const lowest = (m: number) => 31 - Math.clz32(m & -m);

/**
 * Native CSP solver for Shakashaka (puzzle type 11). One variable per white cell: no
 * triangle, or one of the four. Two kinds of constraint, both kept fully (generalized
 * arc) consistent:
 *
 *  - Vertices: the four cells around each grid vertex must fit {@link VALID}. This is
 *    the whole rectangle rule, read locally, so extending an oblique rectangle along an
 *    obstacle, or an empty cell that can only be the corner of a square, falls out of
 *    propagation and probing.
 *  - Numbers: exactly n triangles among the clue's white neighbours.
 *
 * Failed-literal probing at construction and after each assignment; branching on the
 * cell with the fewest values left.
 */
export class ShakashakaModel implements ConstraintModel<ShakashakaSolution> {
  private constructor(
    private readonly spec: Spec,
    private readonly dom: Uint8Array, // per cell: bit mask of values 0-4 (0 for black)
    private readonly dead: boolean
  ) {}

  static fromCanon(canon: ShakashakaCanon): ShakashakaModel {
    const spec = buildSpec(canon);
    const dom = new Uint8Array(spec.rows * spec.cols);
    for (let x = 0; x < dom.length; x++) if (spec.white[x]) dom[x] = ALL;
    const m = new ShakashakaModel(spec, dom, false);
    return m.propagate(
      spec.vertices.map((_, i) => i),
      spec.clues.map((_, i) => i)
    ).probe();
  }

  isDead(): boolean {
    return this.dead;
  }

  isSolved(): boolean {
    if (this.dead) return false;
    for (let x = 0; x < this.dom.length; x++) if (this.spec.white[x] && popcount(this.dom[x]) !== 1) return false;
    return true;
  }

  selectBranch(): Branch | null {
    let best = -1;
    let bestCount = Infinity;
    for (let x = 0; x < this.dom.length; x++) {
      if (!this.spec.white[x]) continue;
      const n = popcount(this.dom[x]);
      if (n > 1 && n < bestCount) {
        best = x;
        bestCount = n;
        if (n === 2) break;
      }
    }
    if (best < 0) return null;
    const candidates: number[] = [];
    for (let v = 0; v <= 4; v++) if (this.dom[best] & (1 << v)) candidates.push(v);
    return { id: best, candidates };
  }

  assign(cell: number, value: number): ConstraintModel<ShakashakaSolution> {
    const m = this.restrict(cell, 1 << value);
    return m.dead ? m : m.probe();
  }

  solution(): ShakashakaSolution {
    const { rows, cols, white } = this.spec;
    return {
      states: Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => (white[r * cols + c] ? lowest(this.dom[r * cols + c]) : 0))
      ),
    };
  }

  // -- propagation ------------------------------------------------------------

  /** A copy with cell's domain cut to `mask`, propagated. */
  private restrict(cell: number, mask: number): ShakashakaModel {
    const next = this.dom[cell] & mask;
    if (next === 0) return new ShakashakaModel(this.spec, this.dom, true);
    if (next === this.dom[cell]) return this;
    const dom = Uint8Array.from(this.dom);
    dom[cell] = next;
    return new ShakashakaModel(this.spec, dom, false).propagate(this.spec.cellVertices[cell], this.spec.cellClues[cell]);
  }

  private propagate(vertexQueue: number[], clueQueue: number[]): ShakashakaModel {
    const { spec, dom } = this;
    const inV = new Uint8Array(spec.vertices.length);
    const inC = new Uint8Array(spec.clues.length);
    const vq: number[] = [];
    const cq: number[] = [];
    const pushV = (i: number) => {
      if (!inV[i]) {
        inV[i] = 1;
        vq.push(i);
      }
    };
    const pushC = (i: number) => {
      if (!inC[i]) {
        inC[i] = 1;
        cq.push(i);
      }
    };
    vertexQueue.forEach(pushV);
    clueQueue.forEach(pushC);
    const changed = (x: number) => {
      spec.cellVertices[x].forEach(pushV);
      spec.cellClues[x].forEach(pushC);
    };
    while (vq.length > 0 || cq.length > 0) {
      if (cq.length > 0) {
        const i = cq.pop()!;
        inC[i] = 0;
        if (!this.reviseClue(spec.clues[i], changed)) return new ShakashakaModel(spec, dom, true);
        continue;
      }
      const i = vq.pop()!;
      inV[i] = 0;
      if (!this.reviseVertex(spec.vertices[i], changed)) return new ShakashakaModel(spec, dom, true);
    }
    return this;
  }

  /** Keep only values with a support in the vertex table. False on a wipe-out. */
  private reviseVertex(v: Vertex, changed: (x: number) => void): boolean {
    const { dom } = this;
    const k = v.cells.length;
    const supported = new Array<number>(k).fill(0);
    // Enumerate every combination of the cells' current values (at most 5^4).
    const walk = (i: number, code: number, picks: number[]) => {
      if (i === k) {
        if (VALID[code]) for (let j = 0; j < k; j++) supported[j] |= 1 << picks[j];
        return;
      }
      let m = dom[v.cells[i]];
      while (m) {
        const val = lowest(m);
        m &= m - 1;
        picks[i] = val;
        walk(i + 1, code + val * POW6[v.quads[i]], picks);
      }
    };
    walk(0, v.base, new Array<number>(k));
    for (let j = 0; j < k; j++) {
      const x = v.cells[j];
      if (supported[j] === dom[x]) continue;
      if (supported[j] === 0) return false;
      dom[x] = supported[j];
      changed(x);
    }
    return true;
  }

  /** Exactly `target` triangles among the clue's cells. False when impossible. */
  private reviseClue(clue: Clue, changed: (x: number) => void): boolean {
    const { dom } = this;
    let must = 0;
    let can = 0;
    for (const x of clue.cells) {
      if (!(dom[x] & 1)) must++;
      if (dom[x] & TRIANGLES) can++;
    }
    if (must > clue.target || can < clue.target) return false;
    if (must === clue.target && can > must) {
      // The rest stay empty.
      for (const x of clue.cells) {
        if (dom[x] & 1 && dom[x] & TRIANGLES) {
          dom[x] = 1;
          changed(x);
        }
      }
    } else if (can === clue.target && can > must) {
      // Every possible one is a triangle.
      for (const x of clue.cells) {
        if (dom[x] & 1 && dom[x] & TRIANGLES) {
          dom[x] &= TRIANGLES;
          changed(x);
        }
      }
    }
    return true;
  }

  /** Failed-literal probing: a value whose choice propagates to a dead end goes. */
  private probe(): ShakashakaModel {
    if (this.dead) return this;
    let m: ShakashakaModel = this;
    for (let changed = true; changed; ) {
      changed = false;
      for (let x = 0; x < m.dom.length; x++) {
        if (!m.spec.white[x] || popcount(m.dom[x]) < 2) continue;
        for (let v = 0; v <= 4; v++) {
          const b = 1 << v;
          if (!(m.dom[x] & b)) continue;
          if (m.restrict(x, b).dead) {
            m = m.restrict(x, ~b & ALL);
            if (m.dead) return m;
            changed = true;
          }
        }
      }
    }
    return m;
  }
}
