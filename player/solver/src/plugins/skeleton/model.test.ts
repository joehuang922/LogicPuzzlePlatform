import { describe, it, expect } from "vitest";
import { gate } from "../../gate";
import { rng } from "../../testing/rng";
import { classifySkeleton } from "./index";
import { Placement } from "./model";
import boards from "./fixtures.json";

/** Rows of '#' cell, '.' not. */
const grid = (rows: string[]) => rows.map((row) => [...row].map((ch) => (ch === "#" ? 1 : 0)));

/** The runs of 2+ cells, as lists of "r,c", read off each row and column as text. */
function runs(cells: number[][]): string[][] {
  const lines = [
    ...cells.map((row, r) => row.map((v, c) => (v ? `${r},${c}` : " "))),
    ...cells[0].map((_, c) => cells.map((row, r) => (row[c] ? `${r},${c}` : " "))),
  ];
  return lines.flatMap((line) => line.join(";").split(" ").map((run) => run.split(";").filter(Boolean))).filter((run) => run.length > 1);
}

/** Every way to letter the cells so that the runs read exactly as the list, by trying them all. */
function bruteForce(cells: number[][], list: string[], alphabet: string): Map<string, string>[] {
  const slots = runs(cells);
  const covered = [...new Set(slots.flat())];
  const want = [...list].sort().join();
  const out: Map<string, string>[] = [];
  for (let n = 0; n < alphabet.length ** covered.length; n++) {
    const fill = new Map(covered.map((x, i) => [x, alphabet[Math.floor(n / alphabet.length ** i) % alphabet.length]]));
    if (slots.map((run) => run.map((x) => fill.get(x)).join("")).sort().join() === want) out.push(fill);
  }
  return out;
}

/** The letters a solution writes, or null if it isn't a proper one. */
function written(cells: number[][], list: string[], placements: Placement[]): Map<string, string> | null {
  const fill = new Map<string, string>();
  const used = new Set<number>();
  const slots = new Set(runs(cells).map((run) => run.join(";")));
  for (const { entry, r, c, dir } of placements) {
    const run = [...list[entry]].map((_, i) => (dir === "across" ? `${r},${c + i}` : `${r + i},${c}`));
    if (used.has(entry) || !slots.delete(run.join(";"))) return null;
    used.add(entry);
    for (const [i, x] of run.entries()) {
      if ((fill.get(x) ?? list[entry][i]) !== list[entry][i]) return null;
      fill.set(x, list[entry][i]);
    }
  }
  return slots.size === 0 ? fill : null;
}

describe("agrees with brute force on random small boards", () => {
  it("matches the exhaustive verdict on 1000 boards", () => {
    const rand = rng(3569);
    const pick = (n: number) => Math.floor(rand() * n);
    const seen = { none: 0, unique: 0, multiple: 0, unknown: 0 };
    let repeats = 0;
    for (let i = 0; i < 1000; ) {
      const [rows, cols] = [[3, 3], [3, 4], [4, 3], [2, 5]][pick(4)];
      const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => (rand() < 0.65 ? 1 : 0)));
      const slots = runs(cells);
      const covered = [...new Set(slots.flat())];
      if (covered.length < 3 || covered.length > 8) continue;
      i++;
      const alphabet = rand() < 0.5 ? "12" : "123";
      const fill = new Map(covered.map((x) => [x, alphabet[pick(alphabet.length)]]));
      const list = slots.map((run) => run.map((x) => fill.get(x)).join(""));
      // A misread letter often leaves no answer.
      if (rand() < 0.4) {
        const w = pick(list.length);
        const at = pick(list[w].length);
        list[w] = list[w].slice(0, at) + alphabet[pick(alphabet.length)] + list[w].slice(at + 1);
      }
      list.sort(() => rand() - 0.5);
      const expected = bruteForce(cells, list, alphabet);
      const { verdict, solution } = classifySkeleton({ cells, entries: list.map((w) => [...w]) });
      const want = expected.length === 0 ? "none" : expected.length === 1 ? "unique" : "multiple";
      expect({ cells, list, verdict }).toEqual({ cells, list, verdict: want });
      if (solution) expect(written(cells, list, solution)).toEqual(expected[0]);
      seen[verdict]++;
      if (verdict === "unique" && new Set(list).size < list.length) repeats++;
    }
    for (const n of [seen.none, seen.unique, seen.multiple, repeats]) expect(n).toBeGreaterThan(50);
  }, 60_000);
});

describe("small boards", () => {
  it("none when slots and list don't match by length", () => {
    const entries = (list: string[]) => list.map((w) => [...w]);
    expect(classifySkeleton({ cells: grid(["###"]), entries: entries(["12"]) }).verdict).toBe("none");
    expect(classifySkeleton({ cells: grid(["###"]), entries: entries(["123", "456"]) }).verdict).toBe("none");
    expect(classifySkeleton({ cells: grid(["#.#"]), entries: [] }).verdict).toBe("none");
  });
});

describe("sample boards (docs)", () => {
  for (const [name, { type, cells, list }] of Object.entries(boards)) {
    it(`proves '${name}' unique`, () => {
      const canon = type === 35 ? { cells: grid(cells), words: list.map((word) => ({ word })) } : { cells: grid(cells), numbers: list };
      expect(gate(type, canon)!.verdict).toBe("unique");
    });
  }
});

describe("gate()", () => {
  // The examples in the two docs.
  const words = { cells: grid(["###", "..#", "..#"]), words: [{ word: "サクラ", hint: "桜" }, { word: "ラッパ" }] };
  const numbers = {
    cells: grid(["##..#", ".####", "#.#.#", "####.", "#..##"]),
    numbers: ["15", "35", "51", "53", "153", "315", "513", "1353", "5315"],
  };

  it("returns the SkeletonPuzzleAnswer shape", () => {
    expect(gate(35, words)).toEqual({
      verdict: "unique",
      solution: { placements: [{ word: 0, r: 0, c: 0, dir: "across" }, { word: 1, r: 0, c: 2, dir: "down" }] },
    });
  });

  it("returns the NumberSkeletonAnswer shape", () => {
    const across = [[2, 0, 0], [8, 1, 1], [7, 3, 0], [3, 4, 3]].map(([number, r, c]) => ({ number, r, c, dir: "across" }));
    const down = [[0, 0, 1], [4, 0, 4], [5, 1, 2], [6, 2, 0], [1, 3, 3]].map(([number, r, c]) => ({ number, r, c, dir: "down" }));
    expect(gate(69, numbers)).toEqual({ verdict: "unique", solution: { placements: [...across, ...down] } });
  });

  it("small kana cross full-size ones", () => {
    // カッタ down through ツキ: ッ is written ツ.
    const canon = { cells: grid(["#.", "##", "#."]), words: [{ word: "カッタ" }, { word: "ツキ" }] };
    expect(gate(35, canon)!.verdict).toBe("unique");
  });

  it("two copies of an entry aren't two solutions", () => {
    expect(gate(69, { cells: grid(["##.##"]), numbers: ["12", "12"] })).toEqual({
      verdict: "unique",
      solution: { placements: [{ number: 0, r: 0, c: 0, dir: "across" }, { number: 1, r: 0, c: 3, dir: "across" }] },
    });
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(69, numbers, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
});
