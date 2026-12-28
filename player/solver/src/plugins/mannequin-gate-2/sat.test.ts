import { describe } from "vitest";
import { validateMannequinGate2 } from "../../../../frontend/src/components/mannequinGate2Rules";
import { agreesWithBruteForce, allGrids, cellsOf, onePiece } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyMannequinGate2 } from "./sat";

describe("Mannequin Gate 2", () => {
  const sizes = [[3, 3], [2, 4], [3, 4]].map(([rows, cols]) => ({
    rows,
    cols,
    joined: allGrids(rows, cols).filter((shaded) => onePiece(cellsOf(shaded, (v) => v === 0))),
  }));

  agreesWithBruteForce("random boards", { boards: 1500, seed: 43 }, classifyMannequinGate2, ({ pick }) => {
    const { rows, cols, joined } = sizes[pick(3)];
    const lines = Array.from({ length: 2 + pick(rows * cols - 5) }, () => {
      const line = [[pick(rows), pick(cols)]];
      for (let left = 1 + pick(4); left > 0 || line.length < 2; left--) {
        const [r, c] = line[line.length - 1];
        const cell = [r + pick(3) - 1, c + pick(3) - 1];
        const inside = cell[0] >= 0 && cell[1] >= 0 && cell[0] < rows && cell[1] < cols;
        if (inside && !line.some(([y, x]) => y === cell[0] && x === cell[1])) line.push(cell);
      }
      return line;
    });
    const canon = { rows, cols, lines };
    return { canon, answers: joined.filter((shaded) => validateMannequinGate2(canon, shaded)).map((shaded) => ({ shaded })) };
  });

  gateSolvesSamples(43, "mannequin-gate-2");
});
