import { LoopSolution } from "../plugins/loop/segments";

/** A loop as its cells [row, col] in order. */
export type Loop = [number, number][];

/** Every loop on a rows x cols grid, once each: walks from its first cell that come back. */
export function allLoops(rows: number, cols: number): Loop[] {
  const out: Loop[] = [];
  const walk = (path: Loop, used: Set<number>) => {
    const [r, c] = path[path.length - 1];
    for (const [y, x] of [[r, c + 1], [r + 1, c], [r, c - 1], [r - 1, c]]) {
      if (y < 0 || x < 0 || y >= rows || x >= cols) continue;
      const id = y * cols + x;
      const first = path[0][0] * cols + path[0][1];
      // Set off to the right and come back from below, so each loop is found one way round.
      if (id === first && path.length > 3) out.push([...path]);
      if (id <= first || used.has(id) || (path.length === 1 && y !== r)) continue;
      walk([...path, [y, x]], new Set([...used, id]));
    }
  };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) walk([[r, c]], new Set([r * cols + c]));
  return out;
}

/** The answer that draws a loop. */
export function edgesOf(rows: number, cols: number, loop: Loop): LoopSolution {
  const h = Array.from({ length: rows }, () => new Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => new Array<number>(cols).fill(0));
  loop.forEach(([r, c], i) => {
    const [y, x] = loop[(i + 1) % loop.length];
    (r === y ? h : v)[Math.min(r, y)][Math.min(c, x)] = 1;
  });
  return { edges: { h, v } };
}
