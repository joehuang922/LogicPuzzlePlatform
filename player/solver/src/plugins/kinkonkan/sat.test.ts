import { describe, expect, it } from "vitest";
import { validateKinkonkan } from "../../../../frontend/src/components/kinkonkanRules";
import { gate } from "../../gate";
import { agreesWithBruteForce } from "../../testing/bruteForce";
import { randomRooms, wallsOf } from "../../testing/rooms";
import { gateSolvesSamples, samples } from "../../testing/samples";
import { KinkonkanCanon, KinkonkanSolution, classifyKinkonkan } from "./sat";

type Side = keyof KinkonkanCanon["clues"];

/** Where light from outside at [row, col] comes out again, as "row,col", and its reflections. */
function shine(mirrors: number[][], row: number, col: number): { out: string; turns: number } {
  const [rows, cols] = [mirrors.length, mirrors[0].length];
  let [dr, dc] = row < 0 ? [1, 0] : row === rows ? [-1, 0] : col < 0 ? [0, 1] : [0, -1];
  let turns = 0;
  for (;;) {
    row += dr;
    col += dc;
    const mirror = mirrors[row]?.[col];
    if (mirror === undefined) return { out: `${row},${col}`, turns };
    if (mirror === 0) continue;
    turns++;
    const sign = mirror === 1 ? -1 : 1;
    [dr, dc] = [sign * dc, sign * dr];
  }
}

/** Every way to put one mirror in each room. */
function placings(room: number[][]): number[][][] {
  const byRoom = new Map<number, [number, number][]>();
  room.forEach((row, r) => row.forEach((id, c) => byRoom.set(id, [...(byRoom.get(id) ?? []), [r, c]])));
  return [...byRoom.values()].reduce<number[][][]>(
    (grids, cells) =>
      grids.flatMap((grid) =>
        cells.flatMap(([r, c]) => [1, 2].map((m) => grid.map((row, y) => row.map((x, i) => (y === r && i === c ? m : x))))),
      ),
    [room.map((row) => row.map(() => 0))],
  );
}

describe("Kinkonkan", () => {
  agreesWithBruteForce("random boards", { boards: 3000, seed: 78, least: 200 }, classifyKinkonkan, ({ rand, pick }) => {
    const [rows, cols] = [[2, 2], [2, 3], [3, 2], [3, 3], [3, 4], [4, 3], [1, 4]][pick(7)];
    let room = randomRooms(rows, cols, rand, 0.5);
    while (placings(room).length > 1500) room = randomRooms(rows, cols, rand, 0.5);
    const all = placings(room);

    // Some of the lights of one placing. Now and then a number is misread.
    const shown = all[pick(all.length)];
    const share = [0.4, 0.7, 1][pick(3)];
    const slots: { side: Side; index: number; row: number; col: number }[] = [
      ...Array.from({ length: cols }, (_, i) => [{ side: "top" as Side, index: i, row: -1, col: i }, { side: "bottom" as Side, index: i, row: rows, col: i }]).flat(),
      ...Array.from({ length: rows }, (_, i) => [{ side: "left" as Side, index: i, row: i, col: -1 }, { side: "right" as Side, index: i, row: i, col: cols }]).flat(),
    ];
    const clues = { top: Array(cols).fill(""), bottom: Array(cols).fill(""), left: Array(rows).fill(""), right: Array(rows).fill("") };
    const pairs: { from: (typeof slots)[0]; out: string; turns: number }[] = [];
    for (const from of slots) {
      const { out, turns } = shine(shown, from.row, from.col);
      const to = slots.find(({ row, col }) => `${row},${col}` === out)!;
      if (clues[from.side][from.index] !== "" || rand() >= share) continue;
      const number = rand() < 0.08 ? Math.max(0, turns + [-1, 1, 2][pick(3)]) : turns;
      const clue = String.fromCharCode(65 + pairs.length) + number;
      clues[from.side][from.index] = clues[to.side][to.index] = clue;
      pairs.push({ from, out, turns: number });
    }
    const fits = (mirrors: number[][]) =>
      pairs.every(({ from, out, turns }) => {
        const light = shine(mirrors, from.row, from.col);
        return light.out === out && light.turns === turns;
      });
    return { canon: { grids: wallsOf(room), clues }, answers: all.filter(fits).map((mirrors) => ({ mirrors })) };
  });

  gateSolvesSamples(78, "kinkonkan");

  it("gives answers the web board accepts", () => {
    for (const { canon } of samples("kinkonkan")) {
      expect(validateKinkonkan(canon, (gate(78, canon)!.solution as KinkonkanSolution).mirrors)).toBe(true);
    }
  });

  it("solves the rule sheet's example", () => {
    const rooms = ["aabbb", "accdb", "eecdd", "feccg", "fffgg"];
    const grids = wallsOf(rooms.map((row) => [...row].map((x) => x.charCodeAt(0))));
    const clues = {
      top: ["", "D2", "", "E3", ""],
      right: ["B2", "B2", "", "F1", "E3"],
      bottom: ["", "A1", "D2", "C1", "F1"],
      left: ["", "C1", "A1", "", ""],
    };
    expect(gate(78, { grids, clues })).toEqual({
      verdict: "unique",
      solution: { mirrors: [[1, 0, 0, 1, 0], [0, 0, 0, 2, 0], [0, 2, 2, 0, 0], [0, 0, 0, 0, 1], [2, 0, 0, 0, 0]] },
    });
  });
});
