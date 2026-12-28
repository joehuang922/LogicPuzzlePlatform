import { describe } from "vitest";
import { validateDumbbell } from "../../../../frontend/src/components/dumbbellRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { wallsOf } from "../../testing/rooms";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyDumbbell } from "./sat";

describe("Dumbbell", () => {
  agreesWithBruteForce("random boards", { boards: 1500, seed: 57 }, classifyDumbbell, ({ rand, pick }) => {
    const [rows, cols] = [[4, 4], [3, 5], [4, 5]][pick(3)];
    // Dumbbells that don't meet, each in a room that takes in cells beside it until none is left.
    const room = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
    const seeds: number[][] = [];
    for (let tries = 0; tries < 12 || seeds.length === 0; tries++) {
      const [r, c, far] = [pick(rows), pick(cols), 2 + pick(2)];
      const d = rand() < 0.5 ? [r, c, r, c + far] : [r, c, r + far, c];
      if (d[2] < rows && d[3] < cols && !seeds.some((e) => meet(d, e))) seeds.push(d);
    }
    seeds.forEach(([r, c, y, x], id) => {
      for (let i = r; i <= y; i++) for (let j = c; j <= x; j++) room[i][j] = id;
    });
    while (room.flat().includes(-1)) {
      const [r, c, way] = [pick(rows), pick(cols), pick(4)];
      const beside = room[r + [1, -1, 0, 0][way]]?.[c + [0, 0, 1, -1][way]] ?? -1;
      if (room[r][c] < 0) room[r][c] = beside;
    }
    const cells = room.map((row) => row.map(() => 0));
    const grids = wallsOf(room);
    const ids = [...new Set(room.flat())];
    /** Every dumbbell of a room, by its ends in reading order. */
    const choices = ids.map((id) => {
      const inside = room.flatMap((row, r) => row.flatMap((v, c) => (v === id ? [[r, c]] : [])));
      return inside.flatMap((a, i) =>
        inside.slice(i + 1).flatMap((b) => ((a[0] === b[0]) !== (a[1] === b[1]) ? [[...a, ...b]] : [])),
      );
    });
    let answers: number[][][] = [[]];
    if (choices.some((all) => all.length === 0)) answers = [];
    for (const all of answers.length > 0 ? choices : []) {
      answers = answers.flatMap((some) =>
        all.filter((d) => !some.some((e) => meet(d, e))).map((d) => [...some, d]),
      );
    }
    // Numbers off one of the answers, a few of them wrong.
    const answer = answers[pick(Math.max(1, answers.length))] ?? [];
    const share = [0.3, 0.7, 1][pick(3)];
    ids.forEach((id, i) => {
      if (!answer[i] || rand() >= share) return;
      const [r, c, y, x] = answer[i];
      const first = room.findIndex((row) => row.includes(id));
      cells[first][room[first].indexOf(id)] = rand() < 0.05 ? 3 + pick(2) : y - r + x - c + 1;
    });
    const canon = { cells, grids };
    return {
      canon,
      answers: answers
        .map((all) => [...all].sort((a, b) => a[0] - b[0] || a[1] - b[1]))
        .filter((all) => validateDumbbell(canon, all as never))
        .map((dumbbells) => ({ dumbbells })),
    };
  });

  gateSolvesSamples(57, "dumbbell");
});

/** Do two dumbbells share a cell? */
const meet = (d: number[], e: number[]) => d[0] <= e[2] && e[0] <= d[2] && d[1] <= e[3] && e[1] <= d[3];
