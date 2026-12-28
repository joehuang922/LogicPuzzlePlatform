import { SearchBudget } from "../../drivers";
import { classifySat, groupsOf } from "../../sat/classify";
import { SatOptions } from "../../sat/solver";
import { neighbours } from "../shading/rooms";

/** Canonical Balloon Box: -1 a grey cell, 0 a white one, n >= 1 a number in a white cell. */
export interface BalloonBoxCanon {
  cells: number[][];
}

interface Walls {
  h: number[][];
  v: number[][];
}

/** The strings' segments, and the walls between grey cells of different balloons. */
export interface BalloonBoxSolution {
  lines: Walls;
  walls: Walls;
}

/**
 * A variable per rectangle of grey cells as large as some number, and one per direction
 * along every segment: strings run from their number to a balloon, so no string can join two
 * numbers. A string carries its number's value from cell to cell, and the balloon it ends in
 * must be that large. Rings of plain cells are cut out lazily.
 */
export function classifyBalloonBox({ cells }: BalloonBoxCanon, budget?: SearchBudget, options?: SatOptions) {
  const [rows, cols] = [cells.length, cells[0].length];
  const board = cells.flat();
  const sizes = [...new Set(board.filter((v) => v > 0))];
  return classifySat<BalloonBoxSolution>((cnf) => {
    const near = neighbours(rows, cols);
    // step[x] -> by neighbour y, "a string goes from x to y".
    const step = near.map((to, x) => new Map(board[x] < 0 ? [] : to.filter((y) => board[y] <= 0).map((y) => [y, cnf.fresh()])));
    const into = near.map((from, x) => from.flatMap((y) => step[y].get(x) ?? []));
    const value = board.map((v) => (v < 0 ? [] : sizes.map(cnf.fresh)));
    board.forEach((v, x) => {
      if (v < 0) return cnf.atMost(1, into[x]);
      cnf.exactlyOne([...step[x].values()]);
      if (v === 0) cnf.exactlyOne(into[x]);
      else cnf.clause(value[x][sizes.indexOf(v)]);
      cnf.atMost(1, value[x]);
      for (const [y, go] of step[x]) {
        const back = step[y].get(x);
        if (back !== undefined && x < y) cnf.clause(go ^ 1, back ^ 1);
        value[y].forEach((q, i) => cnf.clause(go ^ 1, value[x][i] ^ 1, q));
      }
    });

    const over: number[][] = board.map(() => []);
    const balloons: { cells: number[]; picked: number }[] = [];
    board.forEach((v, start) => {
      if (v >= 0) return;
      cnf.checkTime();
      const [top, left] = [Math.floor(start / cols), start % cols];
      let right = cols;
      const covered: number[] = [];
      for (let r = top; r < rows; r++) {
        let end = left;
        while (end < right && board[r * cols + end] < 0) end++;
        right = end;
        for (let c = left; c < right; c++) covered.push(r * cols + c);
        for (let end = left + 1; end <= right; end++) {
          const inside = covered.filter((x) => x % cols < end && Math.floor(x / cols) <= r);
          const size = sizes.indexOf(inside.length);
          if (size < 0) continue;
          const picked = cnf.fresh();
          balloons.push({ cells: inside, picked });
          const ends = inside.flatMap((x) => into[x]);
          cnf.clause(picked ^ 1, ...ends);
          for (const x of inside) {
            over[x].push(picked);
            for (const y of near[x]) {
              const go = step[y].get(x);
              if (go !== undefined) cnf.clause(picked ^ 1, go ^ 1, value[y][size]);
            }
          }
          // One string only: the grey cells it may end in come one after another.
          let earlier: number | undefined;
          for (const q of ends) {
            const upTo = cnf.fresh();
            cnf.clause(q ^ 1, upTo);
            if (earlier !== undefined) {
              cnf.clause(earlier ^ 1, upTo);
              cnf.clause(picked ^ 1, earlier ^ 1, q ^ 1);
            }
            earlier = upTo;
          }
        }
      }
    });
    board.forEach((v, x) => v < 0 && cnf.exactlyOne(over[x]));

    return () => {
      const next = step.map((to) => [...to].find(([, q]) => cnf.on(q))?.[0]);
      const onString = new Set<number>();
      board.forEach((v, x) => {
        for (let y: number | undefined = v > 0 ? x : undefined; y !== undefined; y = next[y]) onString.add(y);
      });
      const stray = board.flatMap((v, x) => (v === 0 && !onString.has(x) ? [x] : []));
      if (stray.length > 0) {
        for (const ring of groupsOf(stray, (x) => [next[x]!, ...near[x].filter((y) => next[y] === x)])) {
          cnf.clause(...ring.flatMap((x) => [...step[x]].flatMap(([y, q]) => (ring.includes(y) ? [] : [q]))));
        }
        return null;
      }
      const lines = { h: grid(rows, cols - 1), v: grid(rows - 1, cols) };
      const walls = { h: grid(rows - 1, cols), v: grid(rows, cols - 1) };
      const id = new Array<number>(board.length).fill(-1);
      balloons.forEach(({ cells: inside, picked }, i) => cnf.on(picked) && inside.forEach((x) => (id[x] = i)));
      const key = balloons.flatMap(({ picked }) => (cnf.on(picked) ? [picked] : []));
      near.forEach((to, x) => {
        const [r, c] = [Math.floor(x / cols), x % cols];
        for (const y of to) {
          if (next[x] === y) key.push(step[x].get(y)!);
          if (y < x) continue;
          const drawn = next[x] === y || next[y] === x ? 1 : 0;
          const wall = id[x] >= 0 && id[y] >= 0 && id[x] !== id[y] ? 1 : 0;
          if (y === x + 1) [lines.h[r][c], walls.v[r][c]] = [drawn, wall];
          else [lines.v[r][c], walls.h[r][c]] = [drawn, wall];
        }
      });
      return { solution: { lines, walls }, key };
    };
  }, budget, options);
}

const grid = (rows: number, cols: number) => Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
