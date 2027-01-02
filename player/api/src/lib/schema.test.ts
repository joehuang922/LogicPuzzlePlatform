import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { validateCanon } from "./schema";

const sample = (i: number) =>
  JSON.parse(
    readFileSync(join(__dirname, `../../../../docs/unequal-sudoku/unequal-sudoku-board-${i}.canon.json`), "utf8")
  );

const zeros = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));
const board = (n: number, extra: Record<string, unknown> = {}) => ({
  ...extra,
  hints: zeros(n, n),
  right: zeros(n, n - 1),
  down: zeros(n - 1, n),
});

describe("unequal sudoku canon (type 29)", () => {
  it("accepts the 9x9 samples and the boxless 6x6", () => {
    for (const i of [1, 2, 3]) expect(() => validateCanon(29, sample(i))).not.toThrow();
  });

  it("accepts a 6x6 with 3x2 boxes", () => {
    expect(() => validateCanon(29, board(6, { room_width: 3, room_height: 2 }))).not.toThrow();
  });

  it("rejects a 6x6 that keeps the default 3x3 boxes", () => {
    expect(() => validateCanon(29, board(6))).toThrow(/3x3 boxes need a 9x9 board/);
  });

  it("rejects room sizes on a boxless board", () => {
    expect(() => validateCanon(29, board(6, { boxes: false, room_width: 3, room_height: 2 }))).toThrow(/no room_width/);
  });

  it("rejects sign grids of the wrong shape", () => {
    const b = board(6, { boxes: false });
    b.right = zeros(6, 4);
    expect(() => validateCanon(29, b)).toThrow(/right signs must be 6x5/);
    const c = board(6, { boxes: false });
    c.down = zeros(6, 6);
    expect(() => validateCanon(29, c)).toThrow(/down signs must be 5x6/);
  });

  it("rejects a digit above N", () => {
    const b = board(6, { boxes: false });
    b.hints[2][3] = 7;
    expect(() => validateCanon(29, b)).toThrow(/R3C4 is 7, but digits run 1-6/);
  });
});

describe("joint sudoku canon (type 64)", () => {
  const jointSample = (i: number) =>
    JSON.parse(
      readFileSync(join(__dirname, `../../../../docs/joint-sudoku/joint-sudoku-board-${i}.canon.json`), "utf8")
    );

  it("accepts the samples and an empty 5x5", () => {
    for (const i of [1, 2]) expect(() => validateCanon(64, jointSample(i))).not.toThrow();
    expect(() => validateCanon(64, board(5))).not.toThrow();
  });

  it("rejects joints other than 0/1, box fields and misshapen grids", () => {
    const b = board(7);
    b.right[0][0] = 2;
    expect(() => validateCanon(64, b)).toThrow();
    expect(() => validateCanon(64, board(7, { boxes: false }))).toThrow();
    const c = board(7);
    c.down.pop();
    expect(() => validateCanon(64, c)).toThrow(/down joints must be 6x7/);
  });

  it("rejects a digit above N", () => {
    const b = board(5);
    b.hints[1][2] = 6;
    expect(() => validateCanon(64, b)).toThrow(/R2C3 is 6, but digits run 1-5/);
  });
});

describe("chain sudoku canon (type 53)", () => {
  const chainSample = () =>
    JSON.parse(readFileSync(join(__dirname, "../../../../docs/chain-sudoku/chain-sudoku-board-1.canon.json"), "utf8"));

  it("accepts the sample", () => {
    expect(() => validateCanon(53, chainSample())).not.toThrow();
  });

  it("rejects link grids of the wrong shape", () => {
    const c = chainSample();
    c.links.dr = zeros(5, 4);
    expect(() => validateCanon(53, c)).toThrow(/dr links must be 5x5/);
  });

  it("rejects a digit above N", () => {
    const c = chainSample();
    c.hints[0][0] = 7;
    expect(() => validateCanon(53, c)).toThrow(/R1C1 is 7, but digits run 1-6/);
  });

  it("rejects format problems", () => {
    const c = chainSample();
    c.links.h[1][1] = 0;
    expect(() => validateCanon(53, c)).toThrow(/Invalid chain sudoku: .*linked into a chain|6 cells/);
  });
});

describe("nikuzuke canon (type 54)", () => {
  const nikuzuke = (name: string) =>
    JSON.parse(readFileSync(join(__dirname, `../../../../docs/nikuzuke/${name}.canon.json`), "utf8"));
  const tiny = (skeletons: number[][][], cells = [[2, 0, 0], [0, 0, 0], [0, 0, 7]]) => ({ cells, skeletons });

  it("accepts the samples", () => {
    for (const name of ["example", "board-nikuzuke-1", "board-nikuzuke-2"]) {
      expect(() => validateCanon(54, nikuzuke(name))).not.toThrow();
    }
  });

  it("rejects a ragged grid, jumps, off-board cells and repeated segments", () => {
    expect(() => validateCanon(54, tiny([], [[1, 0], [0]]))).toThrow(/rectangular/);
    expect(() => validateCanon(54, tiny([[[0, 0], [2, 2]]]))).toThrow(/jumps/);
    expect(() => validateCanon(54, tiny([[[0, 2], [0, 3]]]))).toThrow(/leaves the board/);
    expect(() => validateCanon(54, tiny([[[0, 1], [0, 2]], [[0, 2], [0, 1]]]))).toThrow(/drawn twice/);
    expect(() => validateCanon(54, tiny([[[0, 0]]]))).toThrow(/Invalid canonRepr/);
  });

  it("rejects a skeleton crossing itself or through two clues", () => {
    expect(() => validateCanon(54, tiny([[[0, 1], [1, 2], [1, 1], [0, 2]]]))).toThrow(/crosses itself/);
    expect(() => validateCanon(54, tiny([[[0, 0], [1, 1]], [[1, 1], [2, 2]]]))).toThrow(/two clues/);
  });

  it("accepts two different skeletons crossing", () => {
    expect(() => validateCanon(54, tiny([[[0, 1], [1, 2]], [[0, 2], [1, 1]]]))).not.toThrow();
  });
});

describe("heyamaru canon (type 55)", () => {
  const heyamaru = (name: string) =>
    JSON.parse(readFileSync(join(__dirname, `../../../../docs/heyamaru/${name}.canon.json`), "utf8"));

  it("accepts the samples", () => {
    for (const name of ["example", "board-heyamaru-1", "board-heyamaru-2"]) {
      expect(() => validateCanon(55, heyamaru(name))).not.toThrow();
    }
  });

  it("rejects rooms that don't tile the grid", () => {
    const gap = { width: 2, height: 1, rooms: [{ r: 0, c: 0, w: 1, h: 1, clue: null }] };
    expect(() => validateCanon(55, gap)).toThrow(/Invalid heyamaru: R1C2 is in no room/);
    const overlap = { width: 2, height: 1, rooms: [{ r: 0, c: 0, w: 2, h: 1 }, { r: 0, c: 1, w: 1, h: 1 }] };
    expect(() => validateCanon(55, overlap)).toThrow(/overlap/);
  });

  it("allows a clue up to twice the room's cells", () => {
    const board = (clue: number) => ({ width: 2, height: 1, rooms: [{ r: 0, c: 0, w: 2, h: 1, clue }] });
    expect(() => validateCanon(55, board(4))).not.toThrow();
    expect(() => validateCanon(55, board(5))).toThrow(/more than twice/);
  });
});

describe("ore dango canon (type 58)", () => {
  const sample = (name: string) =>
    JSON.parse(readFileSync(join(__dirname, `../../../../docs/ore-dango/${name}.canon.json`), "utf8"));
  // 3x3, all circles.
  const board = (links: number[][], clues: number[][] = [[-1, -1, -1], [-1, -1, -1], [-1, -1, -1]]) => ({
    circles: [[1, 1, 1], [1, 1, 1], [1, 1, 1]],
    clues,
    links,
  });

  it("accepts the samples", () => {
    for (const name of ["board-ore-dango-1", "board-ore-dango-2", "board-ore-dango-3"]) {
      expect(() => validateCanon(58, sample(name))).not.toThrow();
    }
  });

  it("rejects lines that aren't straight, pass through a circle or leave the board", () => {
    expect(() => validateCanon(58, board([[0, 0, 1, 2]]))).toThrow(/Invalid ore dango: .*45°/);
    expect(() => validateCanon(58, board([[0, 0, 0, 2]]))).toThrow(/passes through the circle at R1C2/);
    expect(() => validateCanon(58, board([[0, 0, 0, 3]]))).toThrow(/leaves the board/);
    const gap = { ...board([[0, 0, 0, 2]]), circles: [[1, 0, 1], [1, 1, 1], [1, 1, 1]] };
    expect(() => validateCanon(58, gap)).not.toThrow();
  });

  it("rejects a number off a circle, branches, loops and two numbers on a skewer", () => {
    const off = { ...board([]), circles: [[0, 1, 1], [1, 1, 1], [1, 1, 1]], clues: [[1, -1, -1], [-1, -1, -1], [-1, -1, -1]] };
    expect(() => validateCanon(58, off)).toThrow(/number 1 at R1C1 has no circle/);
    expect(() => validateCanon(58, board([[0, 1, 1, 1], [1, 0, 1, 1], [1, 1, 1, 2]]))).toThrow(/branch/);
    expect(() => validateCanon(58, board([[0, 0, 0, 1], [0, 1, 1, 1], [0, 0, 1, 1]]))).toThrow(/loop/);
    const twoNumbers = board([[0, 0, 0, 1]], [[1, 2, -1], [-1, -1, -1], [-1, -1, -1]]);
    expect(() => validateCanon(58, twoNumbers)).toThrow(/different numbers \(1, 2\)/);
    const same = board([[0, 0, 0, 1]], [[1, 1, -1], [-1, -1, -1], [-1, -1, -1]]);
    expect(() => validateCanon(58, same)).not.toThrow();
  });

  it("rejects a line drawn twice or overlapping another", () => {
    expect(() => validateCanon(58, board([[0, 0, 0, 1], [0, 1, 0, 0]]))).toThrow(/drawn twice/);
    const gap = { ...board([[0, 0, 0, 2], [0, 0, 0, 2]]), circles: [[1, 0, 1], [1, 1, 1], [1, 1, 1]] };
    expect(() => validateCanon(58, gap)).toThrow(/drawn twice/);
  });
});

describe("three-way road canon (type 56)", () => {
  const road = (name: string) =>
    JSON.parse(readFileSync(join(__dirname, `../../../../docs/three-way-road/${name}.canon.json`), "utf8"));

  it("accepts the samples", () => {
    for (const name of ["example", "1", "2", "3", "4", "5"]) {
      expect(() => validateCanon(56, road(`board-three-way-road-${name}`))).not.toThrow();
    }
  });

  it("rejects misplaced triangles and circles", () => {
    const base = { width: 3, height: 3, triangles: [[1, 1]], circles: [{ dr: 2, dc: 2, color: 0 }] };
    expect(() => validateCanon(56, base)).not.toThrow();
    expect(() => validateCanon(56, { ...base, triangles: [[3, 0]] })).toThrow(/triangle at R4C1 is outside/);
    expect(() => validateCanon(56, { ...base, triangles: [[1, 1], [1, 1]] })).toThrow(/two triangles at R2C2/);
    expect(() => validateCanon(56, { ...base, circles: [{ dr: 3, dc: 3, color: 0 }] })).toThrow(/cell centre/);
    expect(() => validateCanon(56, { ...base, circles: [{ dr: 6, dc: 2, color: 0 }] })).toThrow(/outside/);
    expect(() => validateCanon(56, { ...base, circles: [...base.circles, { dr: 2, dc: 2, color: 1 }] })).toThrow(/two circles/);
    expect(() => validateCanon(56, { ...base, triangles: undefined })).toThrow();
  });
});

describe("dumbbell canon (type 57)", () => {
  const board = (name: string) =>
    JSON.parse(readFileSync(join(__dirname, `../../../../docs/dumbbell/${name}.canon.json`), "utf8"));

  it("accepts the samples", () => {
    for (const name of ["example", "1", "2", "3", "4"]) {
      expect(() => validateCanon(57, board(`board-dumbbell-${name}`))).not.toThrow();
    }
  });

  it("rejects two numbers in a room and walls that don't close", () => {
    const two = { cells: [[3, 4], [0, 0]], grids: { h: [[0, 0]], v: [[0], [0]] } };
    expect(() => validateCanon(57, two)).toThrow(/Invalid dumbbell: two numbers in one room/);
    const dangling = { cells: [[0, 0], [0, 0]], grids: { h: [[1, 0]], v: [[0], [0]] } };
    expect(() => validateCanon(57, dangling)).toThrow(/Invalid dumbbell/);
  });
});

describe("dot plate canon (type 59)", () => {
  const dir = join(__dirname, "../../../../docs/dot-plate");
  const zeros = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));
  const blank = (rows: number, cols: number) => ({
    dots: zeros(rows + 1, cols + 1),
    grids: { h: zeros(rows - 1, cols), v: zeros(rows, cols - 1) },
  });

  it("accepts the samples", () => {
    const names = readdirSync(dir).filter((f) => f.endsWith(".canon.json"));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(() => validateCanon(59, JSON.parse(readFileSync(join(dir, name), "utf8")))).not.toThrow();
    }
  });

  it("rejects a corner dot, a dot with 4 lines and grids that don't fit", () => {
    const corner = blank(3, 3);
    corner.dots[3][0] = 1;
    expect(() => validateCanon(59, corner)).toThrow(/Invalid dot plate: a dot on the corner/);
    const four = blank(3, 3);
    four.dots[1][1] = 1;
    four.grids.h[0][0] = four.grids.h[0][1] = four.grids.v[0][0] = four.grids.v[1][0] = 1;
    expect(() => validateCanon(59, four)).toThrow(/more than 3 lines/);
    const edge = blank(3, 3);
    edge.dots[0][1] = 1;
    edge.grids.v[0][0] = 1;
    expect(() => validateCanon(59, edge)).not.toThrow();
    edge.grids.v[0][1] = 1;
    edge.dots[0][2] = 1;
    expect(() => validateCanon(59, edge)).not.toThrow();
    const bad = blank(3, 3);
    bad.grids.h.pop();
    expect(() => validateCanon(59, bad)).toThrow(/grids.h must be 2x3/);
  });
});

describe("staring arrows 2 canon (type 60)", () => {
  const dir = join(__dirname, "../../../../docs/staring-arrows-2");

  it("accepts the samples", () => {
    const names = readdirSync(dir).filter((f) => f.endsWith(".canon.json"));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(() => validateCanon(60, JSON.parse(readFileSync(join(dir, name), "utf8")))).not.toThrow();
    }
  });

  it("rejects a ragged grid and a number too big for its white neighbours", () => {
    expect(() => validateCanon(60, { cells: [[-1, -1], [-1]] })).toThrow();
    expect(() => validateCanon(60, { cells: [[3, -1], [-1, -1]] })).toThrow(/only 2 white neighbours/);
    expect(() => validateCanon(60, { cells: [[2, -1], [-1, -1]] })).not.toThrow();
    expect(() => validateCanon(60, { cells: [[-1, 6], [-1, -1]] })).toThrow();
  });
});

describe("fake arrow canon (type 61)", () => {
  const dir = join(__dirname, "../../../../docs/fake-arrow");

  it("accepts the samples", () => {
    const names = readdirSync(dir).filter((f) => f.endsWith(".canon.json"));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(() => validateCanon(61, JSON.parse(readFileSync(join(dir, name), "utf8")))).not.toThrow();
    }
  });

  it("rejects a room with no arrow, a stray wall, a bad code and a tiny board", () => {
    const zeros = (r: number, c: number) => Array.from({ length: r }, () => Array(c).fill(0));
    // Two rooms (left and right columns); only the left one has an arrow.
    expect(() =>
      validateCanon(61, { cells: [[1, 0], [0, 0]], grids: { h: zeros(1, 2), v: [[1], [1]] } })
    ).toThrow(/R1C2 has no arrow/);
    expect(() =>
      validateCanon(61, { cells: [[1, 2], [0, 0]], grids: { h: zeros(1, 2), v: [[1], [1]] } })
    ).not.toThrow();
    // A wall that stops halfway.
    expect(() =>
      validateCanon(61, { cells: [[1, 0], [0, 0]], grids: { h: zeros(1, 2), v: [[1], [0]] } })
    ).toThrow(/doesn't close off a room/);
    expect(() => validateCanon(61, { cells: [[5, 0], [0, 0]], grids: { h: zeros(1, 2), v: zeros(2, 1) } })).toThrow();
    expect(() => validateCanon(61, { cells: [[1, 0]], grids: { h: [], v: [[0]] } })).toThrow();
  });
});

describe("block kakuro canon (type 62)", () => {
  const dir = join(__dirname, "../../../../docs/block-kakuro");
  const example = () => JSON.parse(readFileSync(join(dir, "block-kakuro-example.canon.json"), "utf8"));

  it("accepts the samples", () => {
    const names = readdirSync(dir).filter((f) => f.endsWith(".canon.json"));
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(() => validateCanon(62, JSON.parse(readFileSync(join(dir, name), "utf8")))).not.toThrow();
    }
  });

  it("requires blocks and rejects malformed ones", () => {
    const { cells } = example();
    expect(() => validateCanon(62, { cells })).toThrow();
    expect(() => validateCanon(62, { cells, blocks: [] })).not.toThrow();
    const one = (b: object) => validateCanon(62, { cells, blocks: [b] });
    expect(() => one({ top: 3, left: 3, rows: 2, cols: 3, sum: 17 })).toThrow(/off the grid/);
    expect(() => one({ top: 1, left: 2, rows: 2, cols: 2, sum: 20 })).toThrow(/covers the clue cell R2C4/);
    expect(() => one({ top: 2, left: 2, rows: 2, cols: 2, sum: 9 })).toThrow(/can't add up to 9/);
    expect(() => one({ top: 2, left: 2, rows: 2, cols: 2, sum: 31 })).toThrow(/can't add up to 31/);
    expect(() => one({ top: 2, left: 2, rows: 2, cols: 2, sum: 10 })).not.toThrow();
    expect(() => one({ top: 2, left: 2, rows: 2, cols: 2, sum: 30, extra: 1 })).toThrow();
    expect(() =>
      validateCanon(62, {
        cells,
        blocks: [
          { top: 3, left: 3, rows: 2, cols: 2, sum: 17 },
          { top: 4, left: 2, rows: 1, cols: 3, sum: 6 },
        ],
      })
    ).toThrow(/two blocks end at R5C5/);
  });

  it("rejects a block of more than 9 cells", () => {
    const row = [{ type: "clue", right: 45 }, ...Array.from({ length: 10 }, () => ({ type: "empty" }))];
    const cells = [Array.from({ length: 11 }, () => ({ type: "clue" })), row];
    expect(() => validateCanon(62, { cells, blocks: [{ top: 1, left: 1, rows: 1, cols: 10, sum: 45 }] })).toThrow();
  });
});

describe("framed sudoku canon (type 65)", () => {
  const framedSample = (i: number) =>
    JSON.parse(
      readFileSync(join(__dirname, `../../../../docs/framed-sudoku/framed-sudoku-board-${i}.canon.json`), "utf8")
    );

  it("accepts the seven samples", () => {
    for (let i = 1; i <= 7; i++) expect(() => validateCanon(65, framedSample(i))).not.toThrow();
  });

  it("rejects a cage with no sum, two sums, or its sum off its first cell", () => {
    const noSum = framedSample(1);
    noSum.sums[0][0] = 0; // the 12-cage (0,0),(0,1)
    expect(() => validateCanon(65, noSum)).toThrow(/cage at R1C1 has no sum/);
    const twoSums = framedSample(1);
    twoSums.sums[0][1] = 5;
    expect(() => validateCanon(65, twoSums)).toThrow(/cage at R1C1 has 2 sums/);
    const moved = framedSample(1);
    moved.sums[0][1] = 12;
    moved.sums[0][0] = 0;
    expect(() => validateCanon(65, moved)).toThrow(/on its first cell \(R1C1\)/);
  });

  it("rejects a wall that doesn't close off a cage, and a wall split that leaves a cage unsummed", () => {
    const open = { hints: zeros(9, 9), sums: zeros(9, 9), edges: { h: zeros(8, 9), v: zeros(9, 8) } };
    open.sums[0][0] = 405; // one cage, the whole board
    expect(() => validateCanon(65, open)).not.toThrow();
    open.edges.v[0][0] = 1; // a lone wall inside it
    expect(() => validateCanon(65, open)).toThrow(/wall at R1C1 doesn't close off a room/);
    const split = framedSample(1);
    split.edges.h[0][6] = 1; // splits the 11-cage (0,6),(1,6)
    expect(() => validateCanon(65, split)).toThrow(/cage at R2C7 has no sum/);
  });
});

describe("diff-1 sudoku canon (type 67)", () => {
  const diffSample = (i: number) =>
    JSON.parse(
      readFileSync(join(__dirname, `../../../../docs/diff-1-sudoku/diff-1-sudoku-board-${i}.canon.json`), "utf8")
    );

  it("accepts the four samples and an empty 9x9", () => {
    for (const i of [1, 2, 3, 4]) expect(() => validateCanon(67, diffSample(i))).not.toThrow();
    expect(() => validateCanon(67, board(9))).not.toThrow();
  });

  it("rejects other sizes, box fields and double lines other than 0/1", () => {
    expect(() => validateCanon(67, board(6))).toThrow();
    expect(() => validateCanon(67, board(9, { room_width: 3, room_height: 3 }))).toThrow();
    const b = board(9);
    b.down[2][4] = 2;
    expect(() => validateCanon(67, b)).toThrow();
  });
});

describe("calc sudoku canon (type 66)", () => {
  const calcSample = (i: number) =>
    JSON.parse(readFileSync(join(__dirname, `../../../../docs/calc-sudoku/calc-sudoku-board-${i}.canon.json`), "utf8"));

  it("accepts the samples and a board without number grids", () => {
    for (const i of [1, 2]) expect(() => validateCanon(66, calcSample(i))).not.toThrow();
    expect(() => validateCanon(66, board(6, { boxes: false }))).not.toThrow();
  });

  it("rejects a gap with both a sign and a number", () => {
    const b = calcSample(1);
    b.right[0][7] = 1;
    expect(() => validateCanon(66, b)).toThrow(/R1C8-C9 holds both a sign and a number/);
  });

  it("rejects sums and differences out of range", () => {
    const b = calcSample(1);
    b.down_num[0][0] = 2;
    expect(() => validateCanon(66, b)).toThrow(/sum 2 at R1-R2C1/);
    const c = board(6, { boxes: false, right_num: zeros(6, 5), down_num: zeros(5, 6) }) as unknown as { right_num: number[][] };
    c.right_num[0][0] = -6;
    expect(() => validateCanon(66, c)).toThrow(/difference -6/);
    c.right_num[0][0] = 12;
    expect(() => validateCanon(66, c)).toThrow(/sum 12/);
  });

  it("rejects number grids of the wrong shape", () => {
    const b = board(6, { boxes: false, right_num: zeros(6, 4) });
    expect(() => validateCanon(66, b)).toThrow(/right numbers must be 6x5/);
  });
});

describe("number skeleton canon (type 69)", () => {
  const nsSample = (i: number) =>
    JSON.parse(readFileSync(join(__dirname, `../../../../docs/number-skeleton/number-skeleton-board-${i}.canon.json`), "utf8"));

  it("accepts the samples", () => {
    expect(() => validateCanon(69, nsSample(1))).not.toThrow();
    expect(() => validateCanon(69, nsSample(2))).not.toThrow();
  });

  it("rejects slots and numbers that don't match by length", () => {
    const b = nsSample(1);
    b.numbers.pop();
    expect(() => validateCanon(69, b)).toThrow(/4 slots of length 5 but 3 numbers of 5 digits/);
  });

  it("rejects entries that aren't 2+ digits", () => {
    const cells = [[1, 1], [0, 0]];
    expect(() => validateCanon(69, { cells, numbers: ["1a"] })).toThrow(/digits only/);
    expect(() => validateCanon(69, { cells, numbers: ["7"] })).toThrow(/under 2 digits/);
    expect(() => validateCanon(69, { cells, numbers: ["07"] })).not.toThrow();
  });
});

describe("color nonogram canon (type 71)", () => {
  const run = (count: number, color: number) => ({ count, color });
  // red red blue / blue . red
  const good = {
    palette: ["red", "blue"],
    rowClues: [[run(2, 1), run(1, 2)], [run(1, 2), run(1, 1)]],
    colClues: [[run(1, 1), run(1, 2)], [run(1, 1)], [run(1, 2), run(1, 1)]],
  };

  it("accepts the docs sample, touching colors and blank lines", () => {
    const sample = join(__dirname, "../../../../docs/color-nonogram/board-color-nonogram-1.canon.json");
    expect(() => validateCanon(71, JSON.parse(readFileSync(sample, "utf8")))).not.toThrow();
    expect(() => validateCanon(71, good)).not.toThrow();
    expect(() => validateCanon(71, { ...good, rowClues: [...good.rowClues, []] })).not.toThrow();
  });

  it("rejects format problems", () => {
    expect(() => validateCanon(71, { ...good, palette: ["red"] })).toThrow(/palette has 1/);
    expect(() => validateCanon(71, { ...good, palette: ["red", "teal"] })).toThrow();
    expect(() => validateCanon(71, { ...good, palette: ["red", "red"] })).toThrow();
    expect(() => validateCanon(71, { ...good, rowClues: [[run(2, 1), run(1, 1)], good.rowClues[1]] })).toThrow(/row 1 needs 4 cells/);
    expect(() => validateCanon(71, { ...good, rowClues: [[run(1, 1), run(1, 2)], good.rowClues[1]] })).toThrow(/rows have 2 red cells but columns have 3/);
    expect(() => validateCanon(71, { ...good, rowClues: [[run(0, 1)], good.rowClues[1]] })).toThrow();
  });
});

describe("arrow sudoku canon (type 72)", () => {
  const arrowSample = (i: number) =>
    JSON.parse(
      readFileSync(join(__dirname, `../../../../docs/arrow-sudoku/arrow-sudoku-board-${i}.canon.json`), "utf8")
    );
  const withArrows = (...arrows: number[][][]) => ({ hints: zeros(9, 9), arrows });

  it("accepts the three samples and a board with no arrows", () => {
    for (const i of [1, 2, 3]) expect(() => validateCanon(72, arrowSample(i))).not.toThrow();
    expect(() => validateCanon(72, withArrows())).not.toThrow();
  });

  it("accepts two arrows crossing between cells", () => {
    expect(() => validateCanon(72, withArrows([[0, 0], [1, 1]], [[0, 1], [1, 0]]))).not.toThrow();
  });

  it("rejects a lone circle, a jump, a repeat, a shared cell and a cell off the board", () => {
    expect(() => validateCanon(72, withArrows([[0, 0]]))).toThrow();
    expect(() => validateCanon(72, withArrows([[0, 0], [0, 2]]))).toThrow(/jumps from R1C1 to R1C3/);
    expect(() => validateCanon(72, withArrows([[0, 0], [0, 0]]))).toThrow(/jumps/);
    expect(() => validateCanon(72, withArrows([[0, 0], [0, 1], [0, 0]]))).toThrow(/visits R1C1 twice/);
    expect(() => validateCanon(72, withArrows([[0, 0], [0, 1]], [[1, 1], [0, 1]]))).toThrow(/arrows 1 and 2 share R1C2/);
    expect(() => validateCanon(72, withArrows([[8, 8], [9, 8]]))).toThrow();
  });
});

describe("kurodoko canon (type 73)", () => {
  it("accepts a clue grid and rejects ragged rows and negative clues", () => {
    expect(() => validateCanon(73, { cells: [[2, 0], [0, 12]] })).not.toThrow();
    expect(() => validateCanon(73, { cells: [[2, 0], [0]] })).toThrow(/rectangular/);
    expect(() => validateCanon(73, { cells: [[-1, 0], [0, 2]] })).toThrow();
  });
});

describe("sukoro canon (type 74)", () => {
  it("accepts a grid of 0-4 and rejects ragged rows and other numbers", () => {
    expect(() => validateCanon(74, { cells: [[2, 0], [0, 4]] })).not.toThrow();
    expect(() => validateCanon(74, { cells: [[2, 0], [0]] })).toThrow(/rectangular/);
    expect(() => validateCanon(74, { cells: [[5, 0], [0, 2]] })).toThrow();
  });
});

describe("yajisan-kazusan canon (type 75)", () => {
  const clue = { dir: "right", num: 9 };
  it("accepts any arrow clue, too big ones included, and rejects ragged rows and bad clues", () => {
    expect(() => validateCanon(75, { cells: [[clue, null], [null, { dir: "up", num: 0 }]] })).not.toThrow();
    expect(() => validateCanon(75, { cells: [[clue, null], [null]] })).toThrow(/rectangular/);
    expect(() => validateCanon(75, { cells: [[{ dir: "right", num: -1 }]] })).toThrow();
    expect(() => validateCanon(75, { cells: [[{ num: 1 }]] })).toThrow();
  });
});

describe("middle-loop canon (type 76)", () => {
  const board = (...dots: [number, number][]) => ({ width: 4, height: 3, dots: dots.map(([dr, dc]) => ({ dr, dc })) });
  it("accepts dots in cells and on lines, and rejects corners, the border, off the board and doubles", () => {
    expect(() => validateCanon(76, board([1, 1], [1, 2], [2, 1], [5, 7]))).not.toThrow();
    expect(() => validateCanon(76, board())).not.toThrow();
    expect(() => validateCanon(76, board([2, 2]))).toThrow(/corner/);
    expect(() => validateCanon(76, board([0, 1]))).toThrow();
    expect(() => validateCanon(76, board([6, 1]))).toThrow(/outside/);
    expect(() => validateCanon(76, board([1, 8]))).toThrow(/outside/);
    expect(() => validateCanon(76, board([1, 2], [1, 2]))).toThrow(/two dots/);
  });
});

describe("dotchi-loop canon (type 77)", () => {
  const board = { cells: [[0, 1, 2], [1, 0, 0]], grids: { h: [[0, 0, 0]], v: [[1, 0], [1, 0]] } };
  it("accepts circles in rooms, and rejects other cells, misfit walls and walls inside a room", () => {
    expect(() => validateCanon(77, board)).not.toThrow();
    expect(() => validateCanon(77, { ...board, cells: [[0, 3, 2], [1, 0, 0]] })).toThrow();
    expect(() => validateCanon(77, { ...board, cells: [[0, 1, 2], [1, 0]] })).toThrow();
    expect(() => validateCanon(77, { ...board, grids: { h: [[0, 0]], v: board.grids.v } })).toThrow(/match/);
    expect(() => validateCanon(77, { ...board, grids: { h: [[0, 0, 0]], v: [[1, 0], [0, 0]] } })).toThrow(/close off/);
  });
});

describe("kinkonkan canon (type 78)", () => {
  const grids = { h: [[0, 1]], v: [[1], [0]] };
  const clues = { top: ["A1", ""], right: ["", "B0"], bottom: ["", ""], left: ["A1", "B0"] };
  it("accepts paired clues around rooms", () => {
    expect(() => validateCanon(78, { grids, clues })).not.toThrow();
  });
  it("rejects misfit clues or walls, a wall inside a room, and letters that don't pair up", () => {
    expect(() => validateCanon(78, { grids, clues: { ...clues, right: ["B0"] } })).toThrow(/opposite/);
    expect(() => validateCanon(78, { grids: { ...grids, h: [[0]] }, clues })).toThrow(/match/);
    expect(() => validateCanon(78, { grids: { h: [[0, 0]], v: [[1], [0]] }, clues })).toThrow(/close off/);
    expect(() => validateCanon(78, { grids, clues: { ...clues, bottom: ["A1", ""] } })).toThrow(/3 times/);
    expect(() => validateCanon(78, { grids, clues: { ...clues, top: ["A2", ""] } })).toThrow(/two numbers/);
    expect(() => validateCanon(78, { grids, clues: { ...clues, top: ["a1", ""] } })).toThrow();
    expect(() => validateCanon(78, { grids, clues: { ...clues, top: ["1", ""] } })).toThrow();
  });
});

describe("icebarn canon (type 79)", () => {
  const board = {
    cells: [[0, 1, 0], [0, 0, 0]],
    arrows: { h: [[0, 1], [2, 0]], v: [[0, 0, 1]] },
    in: { side: "left", index: 0 },
    out: { side: "right", index: 1 },
  };
  it("accepts a board, and rejects misfit arrows and misplaced tags", () => {
    expect(() => validateCanon(79, board)).not.toThrow();
    expect(() => validateCanon(79, { ...board, cells: [[0, 2, 0], [0, 0, 0]] })).toThrow();
    expect(() => validateCanon(79, { ...board, cells: [[0, 1, 0], [0, 0]] })).toThrow(/differ/);
    expect(() => validateCanon(79, { ...board, arrows: { ...board.arrows, v: [[0, 1]] } })).toThrow(/match/);
    expect(() => validateCanon(79, { ...board, out: { side: "right", index: 2 } })).toThrow(/OUT is off/);
    expect(() => validateCanon(79, { ...board, out: board.in })).toThrow(/same place/);
    expect(() => validateCanon(79, { ...board, in: { side: "middle", index: 0 } })).toThrow();
  });
});
