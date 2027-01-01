import { describe, expect, it } from "vitest";
import { validateDotchiLoop } from "../../../../frontend/src/components/dotchiLoopRules";
import { gate } from "../../gate";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { Loop, allLoops, edgesOf } from "../../testing/loops";
import { randomRooms, wallsOf } from "../../testing/rooms";
import { gateSolvesSamples, samples } from "../../testing/samples";
import { LoopSolution } from "../loop/segments";
import { classifyDotchiLoop } from "./sat";

/** How a loop passes each cell, row by row: "." not at all, "s" straight on, "t" turning. */
function passes(rows: number, cols: number, loop: Loop): string[][] {
  const out = Array.from({ length: rows }, () => Array<string>(cols).fill("."));
  loop.forEach(([r, c], i) => {
    const [pr, pc] = loop[(i + loop.length - 1) % loop.length];
    const [nr, nc] = loop[(i + 1) % loop.length];
    out[r][c] = pr === nr || pc === nc ? "s" : "t";
  });
  return out;
}

/** The loop's passes fit the circles, with one way through the white ones in each room. */
function fits(cells: number[][], room: number[][], pass: string[][]): boolean {
  const way = new Map<number, string>();
  return cells.every((row, r) =>
    row.every((kind, c) => {
      const here = pass[r][c];
      if (kind === 2) return here === ".";
      if (kind === 0) return true;
      const before = way.get(room[r][c]) ?? here;
      way.set(room[r][c], here);
      return here !== "." && here === before;
    }),
  );
}

describe("Dotchi Loop", () => {
  const sizes = [[3, 3], [3, 4], [4, 3], [4, 4], [4, 5], [5, 4], [2, 6]].map(([rows, cols]) => ({
    rows,
    cols,
    loops: allLoops(rows, cols).map((loop) => ({ solution: edgesOf(rows, cols, loop), pass: passes(rows, cols, loop) })),
  }));

  agreesWithBruteForce("random boards", { boards: 3000, seed: 77, least: 200 }, classifyDotchiLoop, ({ rand, pick }) => {
    const { rows, cols, loops } = sizes[pick(sizes.length)];
    const room = randomRooms(rows, cols, rand, 0.35);
    // Circles off one loop: in each room white on its straight cells or on its turns. Now and
    // then one is misread.
    const { pass } = loops[pick(loops.length)];
    const share = [0.3, 0.6, 1][pick(3)];
    const way = new Map(room.flat().map((id) => [id, rand() < 0.5 ? "s" : "t"]));
    const cells: number[][] = pass.map((row, r) =>
      row.map((here, c) => (rand() >= share ? 0 : here === "." ? 2 : here === way.get(room[r][c]) ? 1 : 0)),
    );
    if (rand() < 0.5) cells[pick(rows)][pick(cols)] = pick(3);
    return {
      canon: { cells, grids: wallsOf(room) },
      answers: loops.filter((loop) => fits(cells, room, loop.pass)).map(({ solution }) => solution),
    };
  });

  gateSolvesSamples(77, "dotchi-loop");

  it("gives answers the web board accepts", () => {
    for (const { canon } of samples("dotchi-loop")) {
      expect(validateDotchiLoop(canon, (gate(77, canon)!.solution as LoopSolution).edges)).toBe(true);
    }
  });

  it("solves the rule sheet's example", () => {
    const circles = [".OOOOOO", "OX...O.", "O.O..X.", ".O....O", "X...O..", "OOOXXOX", "......."];
    const rooms = ["aabbccc", "aabbccc", "aabbbcc", "aabbbcc", "aadeeee", "dadeeee", "dddeeee"];
    const cells = circles.map((row) => [...row].map((x) => ".OX".indexOf(x)));
    const grids = wallsOf(rooms.map((row) => [...row].map((x) => x.charCodeAt(0))));
    expect(gate(77, { cells, grids })).toEqual({
      verdict: "unique",
      solution: {
        edges: {
          h: [[1, 1, 0, 1, 0, 1], [0, 0, 0, 0, 1, 0], [0, 0, 1, 0, 0, 0], [1, 1, 0, 1, 1, 1], [0, 0, 0, 1, 1, 0],
            [1, 1, 0, 0, 0, 0], [1, 1, 1, 1, 1, 0]],
          v: [[1, 0, 1, 1, 1, 1, 1], [1, 0, 1, 1, 0, 0, 1], [1, 0, 0, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 0],
            [0, 0, 1, 0, 0, 1, 0], [1, 0, 0, 0, 0, 1, 0]],
        },
      },
    });
  });
});
