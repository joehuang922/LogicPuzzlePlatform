import { SearchBudget } from "../../drivers";
import { classifySat, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours } from "../shading/rooms";

/** Canonical Nikuzuke: 0 no clue, n > 0 a block's size; skeletons are paths of [row, col], 8-way steps. */
export interface NikuzukeCanon {
  cells: number[][];
  skeletons: number[][][];
}

/** 1 = a border below / right of the cell. */
export interface NikuzukeSolution {
  grids: { h: number[][]; v: number[][] };
}

/**
 * A variable per cell and clue: "the cell is in this clue's block". A skeleton's cells are in
 * one block and count as joined. That blocks are in one piece is enforced lazily.
 */
export function classifyNikuzuke({ cells, skeletons }: NikuzukeCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  const board = cells.flat();
  const clues = board.flatMap((v, x) => (v > 0 ? [x] : []));
  return classifySat<NikuzukeSolution>((cnf) => {
    // Counting to a total that can't come out is what SAT is worst at.
    if (clues.reduce((sum, x) => sum + board[x], 0) !== board.length) cnf.clause();
    const near = neighbours(rows, cols);
    const steps = skeletons.flatMap((path) => path.slice(1).map((b, i) => [path[i], b].map(([r, c]) => r * cols + c)));
    const own = clues.map((clue) =>
      board.map((v, x) => {
        const q = cnf.fresh();
        if (v > 0) cnf.clause(x === clue ? q : q ^ 1);
        return q;
      }),
    );
    board.forEach((_, x) => cnf.exactlyOne(own.map((of) => of[x])));
    const middles = new Map<number, number>();
    for (const [a, b] of steps) {
      near[a].push(b);
      near[b].push(a);
      const twin = middles.get(a + b);
      for (const of of own) {
        cnf.clause(of[a] ^ 1, of[b]);
        cnf.clause(of[a], of[b] ^ 1);
        // Only the two diagonals of a 2 x 2 have the same middle.
        if (twin !== undefined) cnf.clause(of[a] ^ 1, of[twin] ^ 1);
      }
      if (Math.abs(a - b) !== 1 && Math.abs(a - b) !== cols) middles.set(a + b, a);
    }
    own.forEach((of, k) => cnf.exactly(board[clues[k]], of));

    return () => {
      let whole = true;
      own.forEach((of, k) => {
        for (const piece of groupsOf(board.flatMap((_, x) => (cnf.on(of[x]) ? [x] : [])), (x) => near[x])) {
          if (piece.includes(clues[k])) continue;
          whole = false;
          const inside = new Set(piece);
          const around = [...new Set(piece.flatMap((x) => near[x]))].filter((x) => !inside.has(x)).map((x) => of[x]);
          for (const x of piece) cnf.clause(of[x] ^ 1, ...around);
        }
      });
      if (!whole) return null;
      const block = board.map((_, x) => own.findIndex((of) => cnf.on(of[x])));
      const border = (r: number, c: number, y: number, x: number) => Number(block[r * cols + c] !== block[y * cols + x]);
      const h = cells.slice(1).map((row, r) => row.map((_, c) => border(r, c, r + 1, c)));
      const v = cells.map((row, r) => row.slice(1).map((_, c) => border(r, c, r, c + 1)));
      return { solution: { grids: { h, v } }, key: block.map((k, x) => own[k][x]) };
    };
  }, budget, options);
}
