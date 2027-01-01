import { describe } from "vitest";
import { oreDangoFormatProblems, validateOreDango } from "../../../../frontend/src/components/oreDangoRules";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { classifyOreDango } from "./sat";

describe("Ore Dango", () => {
  agreesWithBruteForce("random boards", { boards: 1500, seed: 58 }, classifyOreDango, ({ rand, pick }) => {
    const [rows, cols] = [[3, 3], [2, 4]][pick(2)];
    const circles = Array.from({ length: rows }, () => Array.from({ length: cols }, () => Number(rand() < 0.75)));
    const none = circles.map((row) => row.map(() => -1));
    // Lines one at a time, those that branch, ring or pass a circle left out.
    let links: number[][] = [];
    for (let tries = 4 + pick(20); tries > 0; tries--) {
      const [r, c, way, far] = [pick(rows), pick(cols), pick(4), 1 + pick(2)];
      const [dr, dc] = [[0, 1], [1, 0], [1, 1], [1, -1]][way];
      const link = [r, c, r + far * dr, c + far * dc];
      const added = [link];
      if (circles[link[2]]?.[link[3]] === 0) {
        // The line ends on an empty point: bend it on to another one, either end first.
        const [y, x] = [link[2] + pick(3) - 1, link[3] + pick(3) - 1];
        added.push(y < link[2] || (y === link[2] && x < link[3]) ? [y, x, link[2], link[3]] : [link[2], link[3], y, x]);
      }
      if (added.some(([a, b, y, x]) => circles[a]?.[b] === undefined || circles[y]?.[x] === undefined)) continue;
      const more = [...links, ...added].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]);
      if (!oreDangoFormatProblems({ circles, clues: none, links: more } as never).some((p) => p.cells.length > 0)) links = more;
    }
    const points = circles.flatMap((row, r) => row.flatMap((v, c) => (v ? [[r, c]] : [])));
    const all: number[][][] = [];
    for (let set = 0; set < 1 << points.length; set++) {
      const states = none.map((row) => row.map(() => 0));
      points.forEach(([r, c], i) => (states[r][c] = (set >> i) & 1));
      if (validateOreDango({ circles, clues: none, links } as never, states)) all.push(states);
    }
    const clues = none.map((row) => [...row]);
    const answer = all[pick(Math.max(all.length, 1))];
    const near = (r: number, c: number) => links.filter((l) => (l[0] === r && l[1] === c) || (l[2] === r && l[3] === c));
    for (const [r, c] of answer ? points : []) {
      if (rand() < 0.35) continue;
      const skewer = new Set([`${r},${c}`]);
      for (const at of skewer) {
        const [y, x] = at.split(",").map(Number);
        for (const l of near(y, x)) skewer.add(`${l[0]},${l[1]}`).add(`${l[2]},${l[3]}`);
      }
      const black = [...skewer].filter((at) => answer[Number(at[0])][Number(at[2])] === 1).length;
      clues[r][c] = rand() < 0.03 ? pick(3) : black;
    }
    const canon = { circles, clues, links };
    return { canon, answers: all.filter((states) => validateOreDango(canon as never, states)).map((states) => ({ states })) };
  });

  gateSolvesSamples(58, "ore-dango");
});
