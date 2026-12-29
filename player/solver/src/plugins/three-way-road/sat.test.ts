import { describe } from "vitest";
import { validateThreeWayRoad } from "../../../../frontend/src/components/threeWayRoadRules";
import { agreesWithBruteForce, allGrids, cellsOf } from "../../testing/bruteForce";
import { randomCircles } from "../../testing/circles";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyThreeWayRoad } from "./sat";

/** The roads on a grid, each with the triangles it needs: its cells with three ways on. */
function roads(height: number, width: number) {
  return allGrids(height, width).flatMap((states) => {
    const ways = (r: number, c: number) =>
      [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([y, x]) => states[y]?.[x] === 0).length;
    const triangles = cellsOf(states, (v, r, c) => v === 0 && ways(r, c) === 3);
    return validateThreeWayRoad({ width, height, triangles, circles: [] } as never, states) ? [{ states, triangles }] : [];
  });
}

describe("Three-way Road", () => {
  const sizes = [[4, 4], [3, 6], [3, 5]].map(([height, width]) => ({ height, width, all: roads(height, width) }));

  agreesWithBruteForce("random boards", { boards: 1500, seed: 56 }, classifyThreeWayRoad, (dice) => {
    const { height, width, all } = sizes[dice.pick(3)];
    const { states, triangles } = all[dice.pick(all.length)];
    const circles = randomCircles(states, [0, 0.05, 0.2][dice.pick(3)], 0.1, dice);
    const canon = { width, height, triangles, circles };
    return { canon, answers: all.filter((road) => validateThreeWayRoad(canon as never, road.states)).map((road) => ({ states: road.states })) };
  });

  gateSolvesSamples(56, "three-way-road", ({ cells }) => ({ states: cells }));
});
