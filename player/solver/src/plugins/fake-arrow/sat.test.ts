import { describe } from "vitest";
import { validateFakeArrow } from "../../../../frontend/src/components/fakeArrowRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { allLoops, edgesOf } from "../../testing/loops";
import { randomRooms, wallsOf } from "../../testing/rooms";
import { gateSolvesSamples } from "../../testing/samples";
import { FakeArrowSolution, classifyFakeArrow } from "./sat";

describe("Fake Arrow", () => {
  const sizes = [[3, 3], [3, 4], [4, 4]].map(([rows, cols]) => ({ rows, cols, loops: allLoops(rows, cols).map((loop) => ({ loop, ...edgesOf(rows, cols, loop) })) }));

  agreesWithBruteForce("random boards", { boards: 1500, seed: 61 }, classifyFakeArrow, ({ rand, pick }) => {
    const { rows, cols, loops } = sizes[[0, 1, 1, 2][pick(4)]];
    const room = randomRooms(rows, cols, rand, 0.7);
    const { loop } = loops[pick(loops.length)];
    // Arrows along the loop, and a few that point anywhere.
    const cells = room.map((row, r) =>
      row.map((_, c) => {
        const at = loop.findIndex(([y, x]) => y === r && x === c);
        if (rand() < 0.25) return 1 + pick(4);
        if (at < 0 || rand() < 0.5) return 0;
        const [y, x] = loop[(at + 1) % loop.length];
        const [b, a] = loop[(at + loop.length - 1) % loop.length];
        if (y - r !== r - b || x - c !== c - a) return 0;
        return y < r ? 1 : x > c ? 2 : y > r ? 3 : 4;
      }),
    );
    const canon = { cells, grids: wallsOf(room) };
    // One painted arrow per room, every way.
    let painted: number[][][] = [[]];
    for (const id of new Set(room.flat())) {
      const arrows = cells.flatMap((row, r) => row.flatMap((v, c) => (v > 0 && room[r][c] === id ? [[r, c]] : [])));
      painted = painted.flatMap((some) =>
        arrows
          .filter(([r, c]) => !some.some(([y, x]) => Math.abs(r - y) + Math.abs(c - x) === 1))
          .map((cell) => [...some, cell]),
      );
    }
    const answers: FakeArrowSolution[] = [];
    for (const some of painted) {
      const fakes = cells.map((row, r) => row.map((_, c) => Number(some.some(([y, x]) => y === r && x === c))));
      const plain = cells.flatMap((row, r) => row.flatMap((v, c) => (v > 0 && !fakes[r][c] ? [[r, c]] : [])));
      for (const { loop: cellsOn, edges } of loops) {
        if (!plain.every(([r, c]) => cellsOn.some(([y, x]) => y === r && x === c))) continue;
        if (validateFakeArrow(canon, edges, fakes)) answers.push({ edges, fakes });
      }
    }
    return { canon, answers };
  });

  gateSolvesSamples(61, "fake-arrow");
});
