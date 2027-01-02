import { describe, expect, it } from "vitest";
import { validateIcebarn } from "../../../../frontend/src/components/icebarnRules";
import { gate } from "../../gate";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples, samples } from "../../testing/samples";
import { LoopSolution } from "../loop/segments";
import { IcebarnCanon, classifyIcebarn } from "./sat";

type Opening = IcebarnCanon["in"];
/** A line as the cells [row, col] it passes, in order. */
type Line = [number, number][];

/** The way into the board at each side. */
const INWARD = { top: [1, 0], right: [0, -1], bottom: [-1, 0], left: [0, 1] };

function cellAt(rows: number, cols: number, { side, index }: Opening): [number, number] {
  if (side === "top" || side === "bottom") return [side === "top" ? 0 : rows - 1, index];
  return [index, side === "left" ? 0 : cols - 1];
}

/** Every line from IN to OUT by the rules on turning, crossing and staying on the board. */
function allLines(cells: number[][], entry: Opening, out: Opening): Line[] {
  const [rows, cols] = [cells.length, cells[0].length];
  const [er, ec] = cellAt(rows, cols, out);
  const [or, oc] = INWARD[out.side].map((x) => -x);
  const found: Line[] = [];
  const line: Line = [];
  const used = new Set<string>();
  const step = (r: number, c: number, dr: number, dc: number) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) {
      if (r - dr === er && c - dc === ec && dr === or && dc === oc) found.push([...line]);
      return;
    }
    // White cells once; ice once each way, across and up-down.
    const key = cells[r][c] === 0 ? `${r},${c}` : `${r},${c},${dr === 0}`;
    if (used.has(key)) return;
    used.add(key);
    line.push([r, c]);
    const ways = cells[r][c] === 1 ? [[dr, dc]] : [[0, 1], [1, 0], [0, -1], [-1, 0]];
    for (const [y, x] of ways) step(r + y, c + x, y, x);
    line.pop();
    used.delete(key);
  };
  const [r, c] = cellAt(rows, cols, entry);
  step(r, c, INWARD[entry.side][0], INWARD[entry.side][1]);
  return found;
}

/** A line's segments by cell and side, 1 along them (right, down) and 2 back. */
function drawn(rows: number, cols: number, line: Line): { h: number[][]; v: number[][] } {
  const h = Array.from({ length: rows }, () => new Array<number>(cols - 1).fill(0));
  const v = Array.from({ length: rows - 1 }, () => new Array<number>(cols).fill(0));
  line.slice(1).forEach(([r, c], i) => {
    const [y, x] = line[i];
    (r === y ? h : v)[Math.min(r, y)][Math.min(c, x)] = r > y || c > x ? 1 : 2;
  });
  return { h, v };
}

/** Each ice area, by flooding. */
function areas(cells: number[][]): string[][] {
  const left = new Set(cells.flatMap((row, r) => row.flatMap((x, c) => (x === 1 ? [`${r},${c}`] : []))));
  const out: string[][] = [];
  const flood = (r: number, c: number): string[] =>
    left.delete(`${r},${c}`) ? [`${r},${c}`, ...flood(r + 1, c), ...flood(r - 1, c), ...flood(r, c + 1), ...flood(r, c - 1)] : [];
  cells.forEach((row, r) => row.forEach((_, c) => left.has(`${r},${c}`) && out.push(flood(r, c))));
  return out;
}

describe("Icebarn", () => {
  agreesWithBruteForce("random boards", { boards: 3000, seed: 79, least: 200 }, classifyIcebarn, ({ rand, pick }) => {
    const [rows, cols] = [[2, 3], [3, 3], [3, 4], [4, 3], [4, 4], [2, 5]][pick(6)];
    const share = [0.15, 0.35, 0.6][pick(3)];
    const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < share ? 1 : 0)));
    const places = (["top", "right", "bottom", "left"] as const).flatMap((side) =>
      Array.from({ length: side === "top" || side === "bottom" ? cols : rows }, (_, index) => ({ side, index })),
    );
    const entry = places.splice(pick(places.length), 1)[0];
    const out = places[pick(places.length)];
    const lines = allLines(cells, entry, out).map((line) => ({ line, way: drawn(rows, cols, line) }));
    // Some of one line's segments as arrows. Now and then one is misread.
    const model = lines[pick(lines.length)]?.way ?? drawn(rows, cols, []);
    const kept = [0.1, 0.3, 0.5][pick(3)];
    const thin = (grid: number[][]) => grid.map((row) => row.map((x) => (rand() < kept ? x : 0)));
    const arrows = { h: thin(model.h), v: thin(model.v) };
    if (rand() < 0.3) arrows.h[pick(rows)][pick(cols - 1)] = 1 + pick(2);
    const ice = areas(cells);
    const answers = lines.filter(({ line, way }) => {
      const on = new Set(line.map((cell) => cell.join(",")));
      const follows = (clue: number[][], got: number[][]) => clue.every((row, r) => row.every((x, c) => x === 0 || x === got[r][c]));
      return ice.every((area) => area.some((x) => on.has(x))) && follows(arrows.h, way.h) && follows(arrows.v, way.v);
    });
    const ones = (grid: number[][]) => grid.map((row) => row.map((x) => Math.min(x, 1)));
    return {
      canon: { cells, arrows, in: entry, out },
      answers: answers.map(({ way }) => ({ edges: { h: ones(way.h), v: ones(way.v) } })),
    };
  });

  gateSolvesSamples(79, "icebarn");

  it("gives answers the web board accepts", () => {
    for (const { canon } of samples("icebarn")) {
      expect(validateIcebarn(canon, (gate(79, canon)!.solution as LoopSolution).edges)).toBe(true);
    }
  });
});
