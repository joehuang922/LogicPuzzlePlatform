import { SearchBudget } from "../../drivers";
import { asFound, classifySat, joined } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { MajorityCircle, circleClauses } from "../shading/circles";
import { neighbours, toRows } from "../shading/rooms";

/** Canonical Tetro Chain K (schemas/canon/tetro-chain-k.json). */
export interface TetroChainKCanon {
  width: number;
  height: number;
  circles: MajorityCircle[];
}

/** The five tetrominoes, then every way to turn and flip each, as [row, col] cells. */
const TETROMINOES = [
  [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [0, 1], [0, 2], [1, 0]],
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 0], [0, 1], [0, 2], [1, 1]],
].map((shape) => {
  const seen = new Map<string, number[][]>();
  for (let turn = 0; turn < 8; turn++) {
    const moved = shape.map(([r, c]) => {
      const [y, x] = turn & 1 ? [c, r] : [r, c];
      return [turn & 2 ? -y : y, turn & 4 ? -x : x];
    });
    const [top, left] = [0, 1].map((i) => Math.min(...moved.map((cell) => cell[i])));
    const cells = moved.map(([r, c]) => [r - top, c - left]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    seen.set(JSON.stringify(cells), cells);
  }
  return [...seen.values()];
});

/**
 * A variable per cell (shaded or not), per cell and shape, and per place a tetromino can lie
 * with nothing shaded beside it; every shaded cell is under one. Two shaded cells that touch
 * at a corner are in one tetromino exactly when a cell next to both is shaded, so otherwise
 * they may not have the same shape. The chain through the corners is enforced lazily.
 */
export function classifyTetroChainK(canon: TetroChainKCanon, budget?: SearchBudget, options?: SatOptions) {
  const { width, height, circles } = canon;
  return classifySat((cnf) => {
    const near = neighbours(height, width);
    const around = neighbours(height, width, true);
    const shaded = near.map(cnf.fresh);
    const shape = near.map(() => TETROMINOES.map(cnf.fresh));
    circleClauses(cnf, circles, shaded, height, width);
    cnf.clause(...shaded);

    const over: number[][] = near.map(() => []);
    near.forEach((_, start) => {
      cnf.checkTime();
      const [r, c] = [Math.floor(start / width), start % width];
      TETROMINOES.forEach((turns, s) => {
        for (const turned of turns) {
          if (turned.some(([dr, dc]) => r + dr >= height || c + dc >= width)) continue;
          const cells = turned.map(([dr, dc]) => start + dr * width + dc);
          const placed = cnf.fresh();
          for (const x of cells) {
            over[x].push(placed);
            cnf.clause(placed ^ 1, shaded[x]);
            cnf.clause(placed ^ 1, shape[x][s]);
            for (const y of near[x]) if (!cells.includes(y)) cnf.clause(placed ^ 1, shaded[y] ^ 1);
          }
        }
      });
    });
    over.forEach((places, x) => cnf.clause(shaded[x] ^ 1, ...places));

    near.forEach((_, x) => {
      for (const y of around[x]) {
        if (y < x || near[x].includes(y)) continue;
        const between = near[x].filter((z) => near[y].includes(z)).map((z) => shaded[z]);
        TETROMINOES.forEach((_, s) => cnf.clause(shape[x][s] ^ 1, shape[y][s] ^ 1, shaded[x] ^ 1, shaded[y] ^ 1, ...between));
      }
    });

    return () => {
      if (!joined(cnf, shaded, around)) return null;
      const states = toRows(shaded.map((q) => Number(cnf.on(q))), width);
      return { solution: { states }, key: asFound(cnf, shaded) };
    };
  }, budget, options);
}
