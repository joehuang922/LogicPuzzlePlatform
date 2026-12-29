import { SearchBudget } from "../../drivers";
import { asFound, classifySat, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Chain Block: 0 a white cell, n > 0 a clue, -1 a "?" clue. */
export interface ChainBlockCanon {
  cells: number[][];
}

/** A name for a shape that turning and flipping it doesn't change. */
export function shapeName(cells: number[], cols: number): string {
  const names: string[] = [];
  for (let turn = 0; turn < 8; turn++) {
    const moved = cells.map((x) => {
      const [r, c] = [Math.floor(x / cols), x % cols];
      const [a, b] = turn & 1 ? [c, r] : [r, c];
      return [turn & 2 ? -a : a, turn & 4 ? -b : b];
    });
    const [top, left] = [0, 1].map((i) => Math.min(...moved.map((cell) => cell[i])));
    names.push(moved.map(([r, c]) => `${r - top},${c - left}`).sort().join(" "));
  }
  return names.sort()[0];
}

/**
 * A variable per cell and clue: "the cell is in this clue's block". Lazily enforced, as a
 * clause each time an answer breaks one: blocks are in one piece, and no chain has twins
 * (then both blocks' cells are tied to a variable "this clue has this shape").
 */
export function classifyChainBlock({ cells }: ChainBlockCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  const board = cells.flat();
  const clues = board.flatMap((v, x) => (v !== 0 ? [x] : []));
  return classifySat<{ states: number[][] }>((cnf) => {
    const near = neighbours(rows, cols);
    const corners = neighbours(rows, cols, true).map((all, x) => all.filter((y) => !near[x].includes(y)));
    const shaded = near.map(cnf.fresh);
    const own = clues.map((clue, k) => {
      const size = board[clue] > 0 ? board[clue] : board.length;
      const [r, c] = [Math.floor(clue / cols), clue % cols];
      return near.map((_, x) => {
        const q = cnf.fresh();
        const far = Math.abs(Math.floor(x / cols) - r) + Math.abs((x % cols) - c) >= size;
        if (far || (board[x] !== 0 && x !== clue)) cnf.clause(q ^ 1);
        else if (x === clues[k]) cnf.clause(q);
        return q;
      });
    });
    if (clues.length === 0) cnf.clause();
    near.forEach((to, x) => {
      cnf.checkTime();
      const here = own.map((of) => of[x]);
      cnf.clause(shaded[x] ^ 1, ...here);
      here.forEach((q, k) => {
        cnf.clause(q ^ 1, shaded[x]);
        here.slice(0, k).forEach((p) => cnf.clause(q ^ 1, p ^ 1));
        for (const y of to) cnf.clause(q ^ 1, shaded[y] ^ 1, own[k][y]);
      });
    });
    // chained[j][k], j < k: true at least when the two blocks are in one chain.
    const chained = clues.map((_, k) => clues.slice(0, k).map(cnf.fresh));
    const link = (j: number, k: number) => (j < k ? chained[k][j] : chained[j][k]);
    clues.forEach((clue, k) => {
      if (board[clue] > 0) cnf.exactly(board[clue], own[k]);
      const touches: number[] = [];
      near.forEach((_, x) => {
        for (const y of corners[x]) {
          const touch = cnf.fresh();
          touches.push(touch);
          cnf.clause(touch ^ 1, own[k][x]);
          cnf.clause(touch ^ 1, shaded[y]);
          cnf.clause(touch ^ 1, own[k][y] ^ 1);
          clues.forEach((_, j) => j < k && cnf.clause(own[k][x] ^ 1, own[j][y] ^ 1, link(j, k)));
        }
      });
      cnf.clause(...touches);
      clues.forEach((_, j) =>
        clues.forEach((_, i) => {
          if (i < j && i !== k && j !== k) cnf.clause(link(i, k) ^ 1, link(k, j) ^ 1, link(i, j));
        }),
      );
    });

    /** Shape -> the clues it was met at, with "this clue has this shape". */
    const met = new Map<string, Map<number, number>>();
    const known = new Set<string>();
    const recognise = (k: number, block: number[], name: string) => {
      const place = `${k}:${[...block].sort((a, b) => a - b)}`;
      if (known.has(place)) return;
      known.add(place);
      const at = met.get(name) ?? new Map<number, number>();
      met.set(name, at);
      if (!at.has(k)) {
        const is = cnf.fresh();
        for (const [j, other] of at) cnf.clause(is ^ 1, other ^ 1, link(j, k) ^ 1);
        at.set(k, is);
      }
      const inside = new Set(block);
      const around = board[clues[k]] > 0 ? [] : [...new Set(block.flatMap((x) => near[x]))].filter((x) => !inside.has(x));
      cnf.clause(...block.map((x) => own[k][x] ^ 1), ...around.map((x) => shaded[x]), at.get(k)!);
    };

    return () => {
      const blocks = own.map((of) => of.flatMap((q, x) => (cnf.on(q) ? [x] : [])));
      let whole = true;
      blocks.forEach((block, k) => {
        for (const piece of groupsOf(block, (x) => near[x])) {
          if (piece.includes(clues[k])) continue;
          whole = false;
          const inside = new Set(piece);
          const around = [...new Set(piece.flatMap((x) => near[x]))].filter((x) => !inside.has(x)).map((x) => own[k][x]);
          for (const x of piece) cnf.clause(own[k][x] ^ 1, ...around);
        }
      });
      if (!whole) return null;
      const chains = groupsOf(blocks.map((_, k) => k), (k) =>
        blocks.flatMap((block, j) => (j !== k && block.some((x) => corners[x].some((y) => blocks[k].includes(y))) ? [j] : [])),
      );
      let twins = false;
      for (const chain of chains) {
        const names = new Map<string, number>();
        for (const k of chain) {
          const name = shapeName(blocks[k], cols);
          const twin = names.get(name);
          if (twin === undefined) names.set(name, k);
          else {
            twins = true;
            recognise(k, blocks[k], name);
            recognise(twin, blocks[twin], name);
          }
        }
      }
      if (twins) return null;
      return { solution: { states: toRows(shaded.map((q) => Number(cnf.on(q))), cols) }, key: asFound(cnf, shaded) };
    };
  }, budget, options);
}
