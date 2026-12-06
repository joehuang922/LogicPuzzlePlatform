import { CellValues } from "../../types";
import { cellLabel } from "../sudoku/board";
import { Geometry, UnitBoard, geometry } from "../sudoku/units";

/**
 * Canonical chain sudoku (schemas/canon/chain-sudoku.json): an N x N boxless sudoku whose
 * cells are joined by links of three styles. Each link grid holds the style of a link
 * (0 none, 1 black, 2 grey, 3 white):
 * - `h[r][c]` (N x N-1): (r,c)-(r,c+1);
 * - `v[r][c]` (N-1 x N): (r,c)-(r+1,c);
 * - `dr[r][c]` (N-1 x N-1): (r,c)-(r+1,c+1), the `\` of the corner below-right of (r,c);
 * - `dl[r][c]` (N-1 x N-1): (r,c+1)-(r+1,c), the `/` of the same corner.
 * The links of one style that touch form a chain, which takes the place of a box.
 */
export interface ChainSudokuCanon {
  hints: number[][];
  links: ChainLinks;
}

export interface ChainLinks {
  h: number[][];
  v: number[][];
  dr: number[][];
  dl: number[][];
}

export type ChainLinkDir = keyof ChainLinks;

/** Link styles: 1 black, 2 grey, 3 white. */
export const CHAIN_STYLES = [1, 2, 3] as const;
export const CHAIN_STYLE_NAMES: Record<number, string> = { 1: "black", 2: "grey", 3: "white" };

/** One link: its grid and index, the two cells it joins (`[row, col]`) and its style. */
export interface ChainLink {
  dir: ChainLinkDir;
  r: number;
  c: number;
  a: [number, number];
  b: [number, number];
  style: number;
}

/** The two cells (`[row, col]`) a link slot joins. */
export function linkCells(dir: ChainLinkDir, r: number, c: number): [[number, number], [number, number]] {
  switch (dir) {
    case "h":
      return [[r, c], [r, c + 1]];
    case "v":
      return [[r, c], [r + 1, c]];
    case "dr":
      return [[r, c], [r + 1, c + 1]];
    case "dl":
      return [[r, c + 1], [r + 1, c]];
  }
}

/** The link grids' shapes for an N x N board, as [rows, cols]. */
export function linkShape(dir: ChainLinkDir, n: number): [number, number] {
  if (dir === "h") return [n, n - 1];
  if (dir === "v") return [n - 1, n];
  return [n - 1, n - 1];
}

/** Every present link (style 1-3) of an N x N board. */
export function chainLinks(links: ChainLinks, n: number): ChainLink[] {
  const out: ChainLink[] = [];
  for (const dir of ["h", "v", "dr", "dl"] as const) {
    const [rows, cols] = linkShape(dir, n);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const style = links[dir]?.[r]?.[c] ?? 0;
        if (style >= 1 && style <= 3) {
          const [a, b] = linkCells(dir, r, c);
          out.push({ dir, r, c, a, b, style });
        }
      }
    }
  }
  return out;
}

/** A chain: its style and its cells as ids `row * N + col`, in reading order. */
export interface Chain {
  style: number;
  cells: number[];
}

/**
 * The chains of a board: the connected groups of cells joined by links of one style,
 * numbered in reading order of their first cell. A cell with links of two styles sits in
 * two chains, and a cell with no link in none (both format problems).
 */
export function sudokuChains(canon: ChainSudokuCanon): Chain[] {
  const n = canon.hints.length;
  // Union-find over (cell, style) nodes: node = (style - 1) * n * n + cell.
  const parent = Array.from({ length: 3 * n * n }, (_, i) => i);
  const used = new Array<boolean>(3 * n * n).fill(false);
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (const link of chainLinks(canon.links, n)) {
    const base = (link.style - 1) * n * n;
    const a = base + link.a[0] * n + link.a[1];
    const b = base + link.b[0] * n + link.b[1];
    used[a] = used[b] = true;
    parent[find(a)] = find(b);
  }
  const groups = new Map<number, Chain>();
  for (let node = 0; node < used.length; node++) {
    if (!used[node]) continue;
    const root = find(node);
    let chain = groups.get(root);
    if (!chain) {
      chain = { style: Math.floor(node / (n * n)) + 1, cells: [] };
      groups.set(root, chain);
    }
    chain.cells.push(node % (n * n));
  }
  const chains = [...groups.values()];
  for (const chain of chains) chain.cells.sort((x, y) => x - y);
  chains.sort((x, y) => x.cells[0] - y.cells[0] || x.style - y.style);
  return chains;
}

/** Chain index of every cell (`[row][col]`), -1 when the cell is in no chain. A cell in two chains gets the first. */
export function chainIds(canon: ChainSudokuCanon): number[][] {
  const n = canon.hints.length;
  const ids = Array.from({ length: n }, () => Array<number>(n).fill(-1));
  sudokuChains(canon).forEach((chain, k) => {
    for (const id of chain.cells) {
      const [r, c] = [Math.floor(id / n), id % n];
      if (ids[r][c] < 0) ids[r][c] = k;
    }
  });
  return ids;
}

export interface ChainFormatProblem {
  message: string;
  /** Cells to mark, as "col,row" keys. */
  cells: string[];
}

/**
 * Layout problems that block saving (the editors list them, the API rejects them): a cell
 * with links of two styles, a cell with no link, and chains that aren't N cells.
 */
export function chainSudokuFormatProblems(canon: ChainSudokuCanon): ChainFormatProblem[] {
  const n = canon.hints.length;
  const key = (id: number) => `${id % n},${Math.floor(id / n)}`;
  const chains = sudokuChains(canon);
  const styles = Array.from({ length: n * n }, () => new Set<number>());
  for (const chain of chains) for (const id of chain.cells) styles[id].add(chain.style);
  const problems: ChainFormatProblem[] = [];
  const mixed = styles.flatMap((s, id) => (s.size > 1 ? [id] : []));
  if (mixed.length > 0) {
    problems.push({ message: "A cell has links of two different styles", cells: mixed.map(key) });
  }
  const loose = styles.flatMap((s, id) => (s.size === 0 ? [id] : []));
  if (loose.length > 0) {
    problems.push({ message: "Every cell must be linked into a chain", cells: loose.map(key) });
  }
  const wrong = chains.filter((chain) => chain.cells.length !== n);
  if (wrong.length > 0) {
    const sizes = wrong.map((chain) => chain.cells.length).join(", ");
    problems.push({
      message: `Every chain must have ${n} cells (now ${wrong.length === 1 ? "one has" : "some have"} ${sizes})`,
      cells: [...new Set(wrong.flatMap((chain) => chain.cells.map(key)))],
    });
  }
  return problems;
}

/**
 * Rows, columns, then the chains as box units (so locked candidates work between chains
 * and lines), labelled "chain k". Chains that aren't N cells are left out: a board with
 * format problems never reaches the solver through the API.
 */
export function chainGeometry(canon: ChainSudokuCanon): Geometry {
  const n = canon.hints.length;
  const units: number[][] = [];
  for (let r = 0; r < n; r++) units.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) units.push(Array.from({ length: n }, (_, r) => r * n + c));
  units.push(...sudokuChains(canon).filter((chain) => chain.cells.length === n).map((chain) => chain.cells));
  return geometry(
    n * n,
    units,
    units.map((_, u) => (u < n ? "row" : u < 2 * n ? "col" : "box")),
    (id) => `${id % n},${Math.floor(id / n)}`,
    (id) => cellLabel(id, n),
    (u) => (u < n ? `row ${u + 1}` : u < 2 * n ? `column ${u - n + 1}` : `chain ${u - 2 * n + 1}`)
  );
}

/** Givens win; otherwise the player's entry keyed "col,row". Pencil marks are ignored. */
export function buildChainBoard(canon: ChainSudokuCanon, entered: CellValues): UnitBoard {
  const geo = chainGeometry(canon);
  const n = canon.hints.length;
  const values = Array.from({ length: n * n }, (_, id) => {
    const r = Math.floor(id / n);
    const c = id % n;
    const hint = canon.hints[r]?.[c] ?? 0;
    const v = hint !== 0 ? hint : entered[`${c},${r}`] ?? 0;
    return v >= 1 && v <= n ? v : 0;
  });
  return UnitBoard.build(geo, values);
}
