import { describe } from "vitest";
import { balloonsOf, validateBalloonBox } from "../../../../frontend/src/components/balloonBoxRules";
import { Dice, agreesWithBruteForce, allGrids } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { BalloonBoxSolution, classifyBalloonBox } from "./sat";

/** Every answer: strings walked from number to number, then every split of the grey cells. */
function answersOf(cells: number[][]): BalloonBoxSolution[] {
  const [rows, cols] = [cells.length, cells[0].length];
  const numbers = cells.flatMap((row, r) => row.flatMap((v, c) => (v > 0 ? [[r, c]] : [])));
  const whites = cells.flat().filter((v) => v >= 0).length;
  const strings: number[][][][] = [];
  const walk = (paths: number[][][], used: Set<string>) => {
    const path = paths[paths.length - 1];
    const [r, c] = path[path.length - 1];
    for (const [y, x] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      const v = cells[y]?.[x];
      if (v === undefined || v > 0 || used.has(`${y},${x}`)) continue;
      const next = [...paths.slice(0, -1), [...path, [y, x]]];
      const all = new Set([...used, `${y},${x}`]);
      if (v === 0) walk(next, all);
      else if (paths.length < numbers.length) walk([...next, [numbers[paths.length]]], all);
      else if ([...all].filter((k) => cells[Number(k[0])][Number(k[2])] === 0).length + numbers.length === whites) strings.push(next);
    }
  };
  if (numbers.length > 0) walk([[numbers[0]]], new Set());

  const inner = cells.flatMap((row, r) =>
    row.flatMap((v, c) => [[r, c + 1], [r + 1, c]].flatMap(([y, x]) => (v < 0 && cells[y]?.[x] === -1 ? [[r, c, y, x]] : []))),
  );
  const zero = (h: number, w: number) => Array.from({ length: h }, () => new Array<number>(w).fill(0));
  const mark = (pairs: number[][]) => {
    const [across, down] = [zero(rows, cols - 1), zero(rows - 1, cols)];
    for (const [r, c, y, x] of pairs) (r === y ? across : down)[Math.min(r, y)][Math.min(c, x)] = 1;
    return { across, down };
  };
  if (strings.length === 0) return [];
  const splits = allGrids(1, inner.length)
    .map(([picked]) => mark(inner.filter((_, i) => picked[i])))
    .map(({ across, down }) => ({ h: down, v: across }))
    .filter((walls) => balloonsOf({ cells }, walls).rect.every(Boolean));
  return strings.flatMap((paths) => {
    const { across, down } = mark(paths.flatMap((path) => path.slice(1).map((cell, i) => [...path[i], ...cell])));
    return splits.map((walls) => ({ lines: { h: across, v: down }, walls })).filter((answer) => validateBalloonBox({ cells }, answer));
  });
}

/** Up to three balloons, and a string from each through the cells between them. */
function randomBoard({ rand, pick }: Dice): number[][] {
  const [rows, cols] = [[2, 4], [3, 3], [3, 4]][pick(3)];
  const cells = Array.from({ length: rows }, () => new Array<number>(cols).fill(EMPTY));
  const boxes: number[][][] = [];
  for (let n = 1 + pick(4); n > 0; n--) {
    const [r, c, h, w] = [pick(rows), pick(cols), 1 + pick(2), 1 + pick(2)];
    const box = Array.from({ length: h * w }, (_, i) => [r + Math.floor(i / w), c + (i % w)]);
    if (box.some(([y, x]) => cells[y]?.[x] !== EMPTY)) continue;
    for (const [y, x] of box) cells[y][x] = -1;
    boxes.push(box);
  }
  for (const box of boxes) {
    let [r, c] = box[pick(box.length)];
    let length = 0;
    for (let left = 1 + pick(6); left > 0; left--) {
      const next = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => cells[y]?.[x] === EMPTY);
      if (next.length === 0) break;
      if (length++ > 0) cells[r][c] = 0;
      [r, c] = next[pick(next.length)];
      cells[r][c] = rand() < 0.05 ? 1 + pick(4) : box.length;
    }
  }
  return cells;
}

/** A cell of a board in the making. */
const EMPTY = -2;

describe("Balloon Box", () => {
  agreesWithBruteForce("random boards", { boards: 1500, seed: 70 }, classifyBalloonBox, (dice) => {
    let cells = randomBoard(dice);
    while (cells.flat().includes(EMPTY)) cells = randomBoard(dice);
    return { canon: { cells }, answers: answersOf(cells) };
  });

  gateSolvesSamples(70, "balloon-box");
});
