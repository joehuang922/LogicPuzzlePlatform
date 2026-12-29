import { describe } from "vitest";
import { validateHeyamaru } from "../../../../frontend/src/components/heyamaruRules";
import { agreesWithBruteForce, allGrids } from "../../testing/bruteForce";
import { gateSolvesSamples } from "../../testing/samples";
import { HeyamaruCanon, classifyHeyamaru } from "./sat";

describe("Heyamaru", () => {
  const sizes = [[3, 3], [2, 5], [1, 8]].map(([height, width]) => {
    const rooms = [{ r: 0, c: 0, w: width, h: height, clue: null }];
    return { height, width, fitting: allGrids(height, width, 3).filter((states) => validateHeyamaru({ width, height, rooms }, states)) };
  });

  agreesWithBruteForce("random boards", { boards: 1500, seed: 55 }, classifyHeyamaru, ({ rand, pick }) => {
    const { height, width, fitting } = sizes[pick(3)];
    const states = fitting[pick(fitting.length)];
    const rooms: HeyamaruCanon["rooms"] = [];
    const split = (r: number, c: number, h: number, w: number) => {
      if (h > 1 && rand() < 0.7) {
        const at = 1 + pick(h - 1);
        split(r, c, at, w);
        split(r + at, c, h - at, w);
      } else if (w > 1 && rand() < 0.75) {
        const at = 1 + pick(w - 1);
        split(r, c, h, at);
        split(r, c + at, h, w - at);
      } else {
        const total = states.slice(r, r + h).flatMap((row) => row.slice(c, c + w)).reduce((a, b) => a + b, 0);
        rooms.push({ r, c, w, h, clue: rand() < 0.2 ? null : rand() < 0.08 ? pick(4) : total });
      }
    };
    split(0, 0, height, width);
    const canon = { width, height, rooms };
    return { canon, answers: fitting.filter((s) => validateHeyamaru(canon, s)).map((s) => ({ states: s })) };
  });

  gateSolvesSamples(55, "heyamaru");
});
