import Ajv, { ValidateFunction } from "ajv";
import { chainSudokuFormatProblems, linkShape } from "@puzzle/solver";
import sudokuSchema from "../../../../schemas/canon/sudoku.json";
import comboSudokuSchema from "../../../../schemas/canon/combo-sudoku.json";
import nurimazeSchema from "../../../../schemas/canon/nurimaze.json";
import doubleChocoSchema from "../../../../schemas/canon/double-choco.json";
import slitherlinkSchema from "../../../../schemas/canon/slitherlink.json";
import nonogramSchema from "../../../../schemas/canon/nonogram.json";
import masyuSchema from "../../../../schemas/canon/masyu.json";
import pencilsSchema from "../../../../schemas/canon/pencils.json";
import nuritwinSchema from "../../../../schemas/canon/nuritwin.json";
import slalomSchema from "../../../../schemas/canon/slalom.json";
import shakashakaSchema from "../../../../schemas/canon/shakashaka.json";
import kakuroSchema from "../../../../schemas/canon/kakuro.json";
import yajilinSchema from "../../../../schemas/canon/yajilin.json";
import fillominoSchema from "../../../../schemas/canon/fillomino.json";
import litsSchema from "../../../../schemas/canon/lits.json";
import chocoBananaSchema from "../../../../schemas/canon/choco-banana.json";
import numberLinkSchema from "../../../../schemas/canon/number-link.json";
import akariSchema from "../../../../schemas/canon/akari.json";
import hellGolfSchema from "../../../../schemas/canon/hell-golf.json";
import tentaishowSchema from "../../../../schemas/canon/tentaishow.json";
import heyawakeSchema from "../../../../schemas/canon/heyawake.json";
import heyamaruSchema from "../../../../schemas/canon/heyamaru.json";
import shikakuSchema from "../../../../schemas/canon/shikaku.json";
import norinoriSchema from "../../../../schemas/canon/norinori.json";
import nurikabeSchema from "../../../../schemas/canon/nurikabe.json";
import rippleEffectSchema from "../../../../schemas/canon/ripple-effect.json";
import hitoriSchema from "../../../../schemas/canon/hitori.json";
import pictoLinkSchema from "../../../../schemas/canon/picto-link.json";
import kuralinSchema from "../../../../schemas/canon/kuralin.json";
import unequalSudokuSchema from "../../../../schemas/canon/unequal-sudoku.json";
import jointSudokuSchema from "../../../../schemas/canon/joint-sudoku.json";
import diffOneSudokuSchema from "../../../../schemas/canon/diff-1-sudoku.json";
import cornerChainSchema from "../../../../schemas/canon/corner-chain.json";
import sinkaminoSchema from "../../../../schemas/canon/sinkamino.json";
import balanceLinkSchema from "../../../../schemas/canon/balance-link.json";
import lRingSchema from "../../../../schemas/canon/l-ring.json";
import perfectLRingSchema from "../../../../schemas/canon/perfect-l-ring.json";
import doubleLRingSchema from "../../../../schemas/canon/double-l-ring.json";
import mannequinGate2Schema from "../../../../schemas/canon/mannequin-gate-2.json";
import hashiSchema from "../../../../schemas/canon/hashi.json";
import skeletonPuzzleSchema from "../../../../schemas/canon/skeleton-puzzle.json";
import numberSkeletonSchema from "../../../../schemas/canon/number-skeleton.json";
import colorNonogramSchema from "../../../../schemas/canon/color-nonogram.json";
import balloonBoxSchema from "../../../../schemas/canon/balloon-box.json";
import zebraRopeSchema from "../../../../schemas/canon/zebra-rope.json";
import whimsicalKnightSchema from "../../../../schemas/canon/whimsical-knight.json";
import ominoTreeSchema from "../../../../schemas/canon/omino-tree.json";
import minusRoomSchema from "../../../../schemas/canon/minus-room.json";
import tilePaintSchema from "../../../../schemas/canon/tile-paint.json";
import countryRoadSchema from "../../../../schemas/canon/country-road.json";
import picturesqueMazeSchema from "../../../../schemas/canon/picturesque-maze.json";
import irregularNonogramSchema from "../../../../schemas/canon/irregular-nonogram.json";
import yajilixSchema from "../../../../schemas/canon/yajilix.json";
import majorityYajilixSchema from "../../../../schemas/canon/majority-yajilix.json";
import halfFullPaintSchema from "../../../../schemas/canon/half-full-paint.json";
import melonPieSchema from "../../../../schemas/canon/melon-pie.json";
import tetroChainKSchema from "../../../../schemas/canon/tetro-chain-k.json";
import chainBlockSchema from "../../../../schemas/canon/chain-block.json";
import kurodokoSchema from "../../../../schemas/canon/kurodoko.json";
import sukoroSchema from "../../../../schemas/canon/sukoro.json";
import yajisanKazusanSchema from "../../../../schemas/canon/yajisan-kazusan.json";
import middleLoopSchema from "../../../../schemas/canon/middle-loop.json";
import dotchiLoopSchema from "../../../../schemas/canon/dotchi-loop.json";
import kinkonkanSchema from "../../../../schemas/canon/kinkonkan.json";
import icebarnSchema from "../../../../schemas/canon/icebarn.json";
import zigzagSudokuSchema from "../../../../schemas/canon/zigzag-sudoku.json";
import framedSudokuSchema from "../../../../schemas/canon/framed-sudoku.json";
import arrowSudokuSchema from "../../../../schemas/canon/arrow-sudoku.json";
import calcSudokuSchema from "../../../../schemas/canon/calc-sudoku.json";
import diagonalSudokuSchema from "../../../../schemas/canon/diagonal-sudoku.json";
import chainSudokuSchema from "../../../../schemas/canon/chain-sudoku.json";
import nikuzukeSchema from "../../../../schemas/canon/nikuzuke.json";
import threeWayRoadSchema from "../../../../schemas/canon/three-way-road.json";
import dumbbellSchema from "../../../../schemas/canon/dumbbell.json";
import oreDangoSchema from "../../../../schemas/canon/ore-dango.json";
import dotPlateSchema from "../../../../schemas/canon/dot-plate.json";
import staringArrows2Schema from "../../../../schemas/canon/staring-arrows-2.json";
import fakeArrowSchema from "../../../../schemas/canon/fake-arrow.json";
import blockKakuroSchema from "../../../../schemas/canon/block-kakuro.json";

const ajv = new Ajv();

const validators: Record<number, ValidateFunction> = {
  1: ajv.compile(sudokuSchema),
  2: ajv.compile(comboSudokuSchema),
  3: ajv.compile(nurimazeSchema),
  4: ajv.compile(doubleChocoSchema),
  5: ajv.compile(slitherlinkSchema),
  6: ajv.compile(nonogramSchema),
  7: ajv.compile(masyuSchema),
  8: ajv.compile(pencilsSchema),
  9: ajv.compile(nuritwinSchema),
  10: ajv.compile(slalomSchema),
  11: ajv.compile(shakashakaSchema),
  12: ajv.compile(kakuroSchema),
  13: ajv.compile(yajilinSchema),
  14: ajv.compile(fillominoSchema),
  15: ajv.compile(litsSchema),
  16: ajv.compile(chocoBananaSchema),
  17: ajv.compile(numberLinkSchema),
  18: ajv.compile(akariSchema),
  19: ajv.compile(hellGolfSchema),
  20: ajv.compile(tentaishowSchema),
  21: ajv.compile(heyawakeSchema),
  22: ajv.compile(shikakuSchema),
  23: ajv.compile(norinoriSchema),
  24: ajv.compile(nurikabeSchema),
  25: ajv.compile(rippleEffectSchema),
  26: ajv.compile(hitoriSchema),
  27: ajv.compile(pictoLinkSchema),
  28: ajv.compile(kuralinSchema),
  29: ajv.compile(unequalSudokuSchema),
  30: ajv.compile(cornerChainSchema),
  31: ajv.compile(sinkaminoSchema),
  32: ajv.compile(balanceLinkSchema),
  33: ajv.compile(lRingSchema),
  34: ajv.compile(hashiSchema),
  35: ajv.compile(skeletonPuzzleSchema),
  36: ajv.compile(zebraRopeSchema),
  37: ajv.compile(whimsicalKnightSchema),
  38: ajv.compile(ominoTreeSchema),
  39: ajv.compile(minusRoomSchema),
  40: ajv.compile(tilePaintSchema),
  41: ajv.compile(countryRoadSchema),
  42: ajv.compile(perfectLRingSchema),
  43: ajv.compile(mannequinGate2Schema),
  44: ajv.compile(picturesqueMazeSchema),
  45: ajv.compile(irregularNonogramSchema),
  46: ajv.compile(yajilixSchema),
  47: ajv.compile(majorityYajilixSchema),
  48: ajv.compile(halfFullPaintSchema),
  49: ajv.compile(melonPieSchema),
  50: ajv.compile(tetroChainKSchema),
  51: ajv.compile(chainBlockSchema),
  52: ajv.compile(zigzagSudokuSchema),
  53: ajv.compile(chainSudokuSchema),
  54: ajv.compile(nikuzukeSchema),
  55: ajv.compile(heyamaruSchema),
  56: ajv.compile(threeWayRoadSchema),
  57: ajv.compile(dumbbellSchema),
  58: ajv.compile(oreDangoSchema),
  59: ajv.compile(dotPlateSchema),
  60: ajv.compile(staringArrows2Schema),
  61: ajv.compile(fakeArrowSchema),
  62: ajv.compile(blockKakuroSchema),
  63: ajv.compile(diagonalSudokuSchema),
  64: ajv.compile(jointSudokuSchema),
  65: ajv.compile(framedSudokuSchema),
  72: ajv.compile(arrowSudokuSchema),
  73: ajv.compile(kurodokoSchema),
  74: ajv.compile(sukoroSchema),
  75: ajv.compile(yajisanKazusanSchema),
  76: ajv.compile(middleLoopSchema),
  77: ajv.compile(dotchiLoopSchema),
  78: ajv.compile(kinkonkanSchema),
  79: ajv.compile(icebarnSchema),
  66: ajv.compile(calcSudokuSchema),
  67: ajv.compile(diffOneSudokuSchema),
  68: ajv.compile(doubleLRingSchema),
  69: ajv.compile(numberSkeletonSchema),
  70: ajv.compile(balloonBoxSchema),
  71: ajv.compile(colorNonogramSchema),
};

export function validateCanon(puzzleType: number, data: unknown): void {
  const validate = validators[puzzleType];
  if (!validate) {
    throw new Error(`No schema registered for puzzle type ${puzzleType}`);
  }
  if (!validate(data)) {
    const errors = ajv.errorsText(validate.errors);
    throw new Error(`Invalid canonRepr for puzzle type ${puzzleType}: ${errors}`);
  }
  semanticChecks[puzzleType]?.(data);
}

export function checkUnequalSudoku(
  data: {
    room_width?: number;
    room_height?: number;
    boxes?: boolean;
    hints: number[][];
    right: number[][];
    down: number[][];
  },
  name = "unequal sudoku"
): void {
  const n = data.hints.length;
  if (data.boxes === false) {
    if (data.room_width !== undefined || data.room_height !== undefined) {
      throw new Error(`Invalid ${name}: a board without boxes takes no room_width / room_height`);
    }
  } else {
    const rw = data.room_width ?? 3;
    const rh = data.room_height ?? 3;
    if (rw * rh !== n) {
      throw new Error(`Invalid ${name}: ${rw}x${rh} boxes need a ${rw * rh}x${rw * rh} board, not ${n}x${n}`);
    }
  }
  if (data.hints.some((row) => row.length !== n)) {
    throw new Error(`Invalid ${name}: hints must be ${n}x${n}`);
  }
  if (data.right.length !== n || data.right.some((row) => row.length !== n - 1)) {
    throw new Error(`Invalid ${name}: right signs must be ${n}x${n - 1} on a ${n}x${n} board`);
  }
  if (data.down.length !== n - 1 || data.down.some((row) => row.length !== n)) {
    throw new Error(`Invalid ${name}: down signs must be ${n - 1}x${n} on a ${n}x${n} board`);
  }
  data.hints.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v > n) throw new Error(`Invalid ${name}: R${r + 1}C${c + 1} is ${v}, but digits run 1-${n}`);
    })
  );
}

/**
 * Calc sudoku (type 66): unequal sudoku's board and signs, plus sums and differences
 * (right_num / down_num, the sign grids' shapes): 0 = none, 3..2N-1 = sum, -1..-(N-1) =
 * difference. A gap holds a sign or a number, never both. Mirrors calcSudokuFormatProblems
 * in frontend/src/components/calcSudokuRules.ts.
 */
export function checkCalcSudoku(data: {
  room_width?: number;
  room_height?: number;
  boxes?: boolean;
  hints: number[][];
  right: number[][];
  down: number[][];
  right_num?: number[][];
  down_num?: number[][];
}): void {
  checkUnequalSudoku(data, "calc sudoku");
  const n = data.hints.length;
  const grids: [string, number[][] | undefined, number[][], number, number][] = [
    ["right", data.right_num, data.right, n, n - 1],
    ["down", data.down_num, data.down, n - 1, n],
  ];
  for (const [dir, nums, signs, rows, cols] of grids) {
    if (!nums) continue;
    if (nums.length !== rows || nums.some((row) => row.length !== cols)) {
      throw new Error(`Invalid calc sudoku: ${dir} numbers must be ${rows}x${cols} on a ${n}x${n} board`);
    }
    nums.forEach((row, r) =>
      row.forEach((v, c) => {
        const at = dir === "right" ? `R${r + 1}C${c + 1}-C${c + 2}` : `R${r + 1}-R${r + 2}C${c + 1}`;
        if (v > 0 && (v < 3 || v > 2 * n - 1)) {
          throw new Error(`Invalid calc sudoku: the sum ${v} at ${at} can't be two different digits 1-${n}`);
        }
        if (v < 0 && -v > n - 1) {
          throw new Error(`Invalid calc sudoku: the difference ${v} at ${at} is too big for digits 1-${n}`);
        }
        if (v !== 0 && signs[r][c] !== 0) {
          throw new Error(`Invalid calc sudoku: the gap at ${at} holds both a sign and a number`);
        }
      })
    );
  }
}

/**
 * Joint sudoku (type 64): an N x N board (hints' side, 4..9) with joint grids of the
 * matching shapes (right N x N-1, down N-1 x N) and digits 1..N.
 */
export function checkJointSudoku(data: { hints: number[][]; right: number[][]; down: number[][] }): void {
  const n = data.hints.length;
  if (data.hints.some((row) => row.length !== n)) {
    throw new Error(`Invalid joint sudoku: hints must be ${n}x${n}`);
  }
  if (data.right.length !== n || data.right.some((row) => row.length !== n - 1)) {
    throw new Error(`Invalid joint sudoku: right joints must be ${n}x${n - 1} on a ${n}x${n} board`);
  }
  if (data.down.length !== n - 1 || data.down.some((row) => row.length !== n)) {
    throw new Error(`Invalid joint sudoku: down joints must be ${n - 1}x${n} on a ${n}x${n} board`);
  }
  data.hints.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v > n) throw new Error(`Invalid joint sudoku: R${r + 1}C${c + 1} is ${v}, but digits run 1-${n}`);
    })
  );
}

/**
 * Chain sudoku (type 53): an N x N board (hints' side), link grids of the matching
 * shapes, digits 1..N, and the editors' format rules: no cell with links of two styles,
 * every cell in a chain, every chain N cells.
 */
export function checkChainSudoku(data: {
  hints: number[][];
  links: { h: number[][]; v: number[][]; dr: number[][]; dl: number[][] };
}): void {
  const n = data.hints.length;
  if (data.hints.some((row) => row.length !== n)) {
    throw new Error(`Invalid chain sudoku: hints must be ${n}x${n}`);
  }
  for (const dir of ["h", "v", "dr", "dl"] as const) {
    const [rows, cols] = linkShape(dir, n);
    const grid = data.links[dir];
    if (grid.length !== rows || grid.some((row) => row.length !== cols)) {
      throw new Error(`Invalid chain sudoku: ${dir} links must be ${rows}x${cols} on a ${n}x${n} board`);
    }
  }
  data.hints.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v > n) throw new Error(`Invalid chain sudoku: R${r + 1}C${c + 1} is ${v}, but digits run 1-${n}`);
    })
  );
  const problems = chainSudokuFormatProblems(data);
  if (problems.length > 0) {
    throw new Error(`Invalid chain sudoku: ${problems.map((p) => p.message).join("; ")}`);
  }
}

// Cheap consistency checks a JSON schema can't express, run after it passes. Unlike the
// solver gate these need no solver: they reject canons that are impossible on their face
// (typically a mis-parse) for types the gate doesn't cover.
interface RoomTiling {
  width: number;
  height: number;
  rooms: { r: number; c: number; w: number; h: number; clue?: number | null }[];
}

// Rectangular rooms (Heyawake, Heyamaru) are the board's format, so they must tile the
// grid exactly: every cell in exactly one room. Editors may hold interim layouts that
// don't; this keeps one from ever being stored.
export function checkRoomTiling(name: string, data: RoomTiling): void {
  const { width, height, rooms } = data;
  const cover = Array.from({ length: height }, () => Array<number>(width).fill(0));
  for (const room of rooms) {
    if (room.r + room.h > height || room.c + room.w > width) {
      throw new Error(
        `Invalid ${name}: room at R${room.r + 1}C${room.c + 1} (${room.w}x${room.h}) runs off the ${width}x${height} grid`
      );
    }
    for (let r = room.r; r < room.r + room.h; r++) {
      for (let c = room.c; c < room.c + room.w; c++) {
        if (cover[r][c]++ > 0) {
          throw new Error(`Invalid ${name}: rooms overlap at R${r + 1}C${c + 1}`);
        }
      }
    }
  }
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (cover[r][c] === 0) throw new Error(`Invalid ${name}: R${r + 1}C${c + 1} is in no room`);
    }
  }
}

/** Heyamaru (type 55) format problems; see semanticChecks[55]. */
export function checkHeyamaru(data: RoomTiling): void {
  checkRoomTiling("heyamaru", data);
  for (const room of data.rooms) {
    if (room.clue != null && room.clue > 2 * room.w * room.h) {
      throw new Error(
        `Invalid heyamaru: room at R${room.r + 1}C${room.c + 1} has clue ${room.clue}, more than twice its ${room.w * room.h} cells`
      );
    }
  }
}

/** Nikuzuke (type 54) format problems; see semanticChecks[54]. */
export function checkNikuzuke(data: { cells: number[][]; skeletons: number[][][] }): void {
  const rows = data.cells.length;
  const cols = data.cells[0].length;
  const fail = (msg: string) => {
    throw new Error(`Invalid nikuzuke: ${msg}`);
  };
  if (data.cells.some((row) => row.length !== cols)) fail("cells must be rectangular");
  const at = (p: number[]) => `R${p[0] + 1}C${p[1] + 1}`;
  const segs = new Map<string, [number[], number[]]>();
  data.skeletons.forEach((path, i) => {
    for (const p of path) if (p[0] >= rows || p[1] >= cols) fail(`skeleton ${i + 1} leaves the board at ${at(p)}`);
    for (let j = 1; j < path.length; j++) {
      const [a, b] = [path[j - 1], path[j]];
      const dr = Math.abs(a[0] - b[0]);
      const dc = Math.abs(a[1] - b[1]);
      if (dr > 1 || dc > 1 || dr + dc === 0) fail(`skeleton ${i + 1} jumps from ${at(a)} to ${at(b)}`);
      const [x, y] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a];
      const key = `${x[0]},${x[1]}-${y[0]},${y[1]}`;
      if (segs.has(key)) fail(`the segment ${at(a)}-${at(b)} is drawn twice`);
      segs.set(key, [x, y]);
    }
  });
  // Skeleton groups: cells joined by segments.
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let x = k;
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  const node = (p: number[]) => {
    const k = `${p[0]},${p[1]}`;
    if (!parent.has(k)) parent.set(k, k);
    return k;
  };
  for (const [a, b] of segs.values()) parent.set(find(node(a)), find(node(b)));
  const corners = new Map<string, number[][]>();
  for (const [a, b] of segs.values()) {
    if (a[0] === b[0] || a[1] === b[1]) continue;
    const k = `${Math.max(a[0], b[0])},${Math.max(a[1], b[1])}`;
    if (corners.has(k)) {
      if (find(node(corners.get(k)![0])) === find(node(a))) fail(`a skeleton crosses itself at ${at(a)}-${at(b)}`);
    } else corners.set(k, [a, b]);
  }
  const clueOf = new Map<string, string>();
  for (const k of parent.keys()) {
    const [r, c] = k.split(",").map(Number);
    if (data.cells[r][c] <= 0) continue;
    const g = find(k);
    if (clueOf.has(g)) fail(`one skeleton passes through two clues (${clueOf.get(g)}, R${r + 1}C${c + 1})`);
    clueOf.set(g, `R${r + 1}C${c + 1}`);
  }
}

/**
 * Block Kakuro (type 62) format problems; see semanticChecks[62]. Mirrors
 * blockKakuroFormatProblems in frontend/src/components/blockKakuroRules.ts: a
 * rectangular grid, and every block on the grid, over empty cells only, of at
 * most 9 cells, with a sum its size can reach, and no two blocks sharing the
 * bottom-right cell their sums are printed in.
 */
export function checkBlockKakuro(data: {
  cells: { type: string }[][];
  blocks: { top: number; left: number; rows: number; cols: number; sum: number }[];
}): void {
  const fail = (msg: string) => {
    throw new Error(`Invalid block kakuro: ${msg}`);
  };
  const rows = data.cells.length;
  const cols = data.cells[0].length;
  if (data.cells.some((row) => row.length !== cols)) fail("cells must be rectangular");
  const corners = new Set<string>();
  for (const b of data.blocks) {
    const name = `the block at R${b.top + 1}C${b.left + 1}`;
    if (b.top + b.rows > rows || b.left + b.cols > cols) fail(`${name} runs off the grid`);
    const n = b.rows * b.cols;
    if (n > 9) fail(`${name} has ${n} cells (at most 9)`);
    for (let r = b.top; r < b.top + b.rows; r++) {
      for (let c = b.left; c < b.left + b.cols; c++) {
        if (data.cells[r][c].type !== "empty") fail(`${name} covers the clue cell R${r + 1}C${c + 1}`);
      }
    }
    const min = (n * (n + 1)) / 2;
    const max = (n * (19 - n)) / 2;
    if (b.sum < min || b.sum > max) fail(`${name}: ${n} different digits can't add up to ${b.sum}`);
    const corner = `${b.top + b.rows - 1},${b.left + b.cols - 1}`;
    if (corners.has(corner)) fail(`two blocks end at R${b.top + b.rows}C${b.left + b.cols}`);
    corners.add(corner);
  }
}

/**
 * Staring Arrows 2 (type 60) format problems; see semanticChecks[60]. Mirrors
 * staringArrows2FormatProblems in frontend/src/components/staringArrows2Rules.ts: the
 * grid is rectangular and at least 2x2, and no number is larger than its count of white
 * neighbours.
 */
export function checkStaringArrows2(data: { cells: number[][] }): void {
  const fail = (msg: string) => {
    throw new Error(`Invalid staring arrows 2: ${msg}`);
  };
  const rows = data.cells.length;
  const cols = data.cells[0].length;
  if (data.cells.some((row) => row.length !== cols)) fail("cells must be rectangular");
  if (rows < 2 || cols < 2) fail("the board must be at least 2x2 cells");
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = data.cells[r][c];
      if (v < 0 || v > 4) continue;
      let white = 0;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (data.cells[r + dr]?.[c + dc] === -1) white++;
      }
      if (v > white) fail(`the ${v} at R${r + 1}C${c + 1} has only ${white} white neighbours`);
    }
  }
}

/**
 * Dot Plate (type 59) format problems; see semanticChecks[59]. Mirrors
 * dotPlateFormatProblems in frontend/src/components/dotPlateRules.ts: the dot grid is
 * rectangular and at least 3x3 points, the given lines fit it, no dot sits on a corner
 * and no dot has more than 3 lines (border and given lines).
 */
export function checkDotPlate(data: { dots: number[][]; grids: { h: number[][]; v: number[][] } }): void {
  const fail = (msg: string) => {
    throw new Error(`Invalid dot plate: ${msg}`);
  };
  const rows = data.dots.length - 1;
  const cols = data.dots[0].length - 1;
  if (data.dots.some((row) => row.length !== cols + 1)) fail("dots must be rectangular");
  if (rows < 2 || cols < 2) fail("the board must be at least 2x2 cells");
  const { h, v } = data.grids;
  if (h.length !== rows - 1 || h.some((row) => row.length !== cols)) {
    fail(`grids.h must be ${rows - 1}x${cols}`);
  }
  if (v.length !== rows || v.some((row) => row.length !== cols - 1)) {
    fail(`grids.v must be ${rows}x${cols - 1}`);
  }
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      if (data.dots[r][c] !== 1) continue;
      const at = `point R${r}C${c}`;
      const onRow = r === 0 || r === rows;
      const onCol = c === 0 || c === cols;
      if (onRow && onCol) fail(`a dot on the corner ${at}`);
      // Border edges along the side the point sits on, plus its interior edges.
      let lines = (onRow ? 2 : 0) + (onCol ? 2 : 0);
      if (!onRow) {
        if (c > 0) lines += h[r - 1][c - 1];
        if (c < cols) lines += h[r - 1][c];
      }
      if (!onCol) {
        if (r > 0) lines += v[r - 1][c - 1];
        if (r < rows) lines += v[r][c - 1];
      }
      if (lines > 3) fail(`the dot at ${at} has more than 3 lines`);
    }
  }
}

/**
 * Ore Dango (type 58) format problems; see semanticChecks[58]. Mirrors
 * oreDangoFormatProblems in frontend/src/components/oreDangoRules.ts: numbers sit on
 * circles; a line runs across, down or at 45° between two circles on the board, through
 * no circle, drawn once and overlapping no other line; skewers don't branch or loop and
 * carry one number at most (repeated copies of it are fine).
 */
export function checkOreDango(data: { circles: number[][]; clues: number[][]; links: number[][] }): void {
  const fail = (msg: string) => {
    throw new Error(`Invalid ore dango: ${msg}`);
  };
  const rows = data.circles.length;
  const cols = data.circles[0].length;
  if (data.circles.some((row) => row.length !== cols)) fail("circles must be rectangular");
  if (data.clues.length !== rows || data.clues.some((row) => row.length !== cols)) {
    fail(`clues must be ${rows}x${cols} like circles`);
  }
  const at = (r: number, c: number) => `R${r + 1}C${c + 1}`;
  const circle = (r: number, c: number) => data.circles[r]?.[c] === 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (data.clues[r][c] >= 0 && !circle(r, c)) fail(`number ${data.clues[r][c]} at ${at(r, c)} has no circle`);
    }
  }
  const norm = (a: number[], b: number[]) =>
    (a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? [...a, ...b] : [...b, ...a]).join(",");
  const lines = new Set<string>();
  const steps = new Set<string>();
  const adj = new Map<string, string[]>();
  for (const [r1, c1, r2, c2] of data.links) {
    const name = `line ${at(r1, c1)}-${at(r2, c2)}`;
    if ([r1, r2].some((r) => r >= rows) || [c1, c2].some((c) => c >= cols)) fail(`${name} leaves the board`);
    const dr = r2 - r1;
    const dc = c2 - c1;
    if ((dr === 0 && dc === 0) || (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc))) {
      fail(`${name} isn't across, down or at 45°`);
    }
    if (!circle(r1, c1) || !circle(r2, c2)) fail(`${name} doesn't end on a circle at both ends`);
    const n = Math.max(Math.abs(dr), Math.abs(dc));
    const [sr, sc] = [Math.sign(dr), Math.sign(dc)];
    for (let i = 1; i < n; i++) {
      if (circle(r1 + sr * i, c1 + sc * i)) fail(`${name} passes through the circle at ${at(r1 + sr * i, c1 + sc * i)}`);
    }
    const k = norm([r1, c1], [r2, c2]);
    if (lines.has(k)) fail(`${name} is drawn twice`);
    lines.add(k);
    for (let i = 0; i < n; i++) {
      const s = norm([r1 + sr * i, c1 + sc * i], [r1 + sr * (i + 1), c1 + sc * (i + 1)]);
      if (steps.has(s)) fail(`${name} overlaps another line`);
      steps.add(s);
    }
    const [a, b] = [`${r1},${c1}`, `${r2},${c2}`];
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  }
  for (const [k, ns] of adj) {
    if (ns.length > 2) {
      const [r, c] = k.split(",").map(Number);
      fail(`the circle at ${at(r, c)} has ${ns.length} lines (a skewer can't branch)`);
    }
  }
  const seen = new Set<string>();
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const group: string[] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const k = stack.pop()!;
      group.push(k);
      for (const n of adj.get(k)!) if (!seen.has(n)) { seen.add(n); stack.push(n); }
    }
    const edges = group.reduce((sum, k) => sum + adj.get(k)!.length, 0) / 2;
    const [r0, c0] = group[0].split(",").map(Number);
    if (edges >= group.length) fail(`the skewer through ${at(r0, c0)} closes into a loop`);
    const numbers = new Set(group.map((k) => k.split(",").map(Number)).map(([r, c]) => data.clues[r][c]).filter((v) => v >= 0));
    if (numbers.size > 1) fail(`the skewer through ${at(r0, c0)} has different numbers (${[...numbers].join(", ")})`);
  }
}

const semanticChecks: Record<number, (data: any) => void> = {
  // Sudoku: rooms are room_width x room_height (default 3x3) and the board is N x N with
  // N = room_width * room_height <= 30 (the solver's candidate bit masks), digits 1..N.
  1: (data: { room_width?: number; room_height?: number; hints: number[][] }) => {
    const rw = data.room_width ?? 3;
    const rh = data.room_height ?? 3;
    const n = rw * rh;
    if (n > 30) {
      throw new Error(`Invalid sudoku: ${rw}x${rh} rooms make a ${n}x${n} board; at most 30x30 is supported`);
    }
    if (data.hints.length !== n || data.hints.some((row) => row.length !== n)) {
      throw new Error(`Invalid sudoku: ${rw}x${rh} rooms need a ${n}x${n} grid of hints`);
    }
    data.hints.forEach((row, r) =>
      row.forEach((v, c) => {
        if (v > n) throw new Error(`Invalid sudoku: R${r + 1}C${c + 1} is ${v}, but digits run 1-${n}`);
      })
    );
  },
  // Unequal sudoku: an N x N board (4..9) with boxes room_width x room_height (default
  // 3x3) and N = their product, or `boxes: false` (rows and columns only) with N the
  // hints' side. The sign grids are N x N-1 (right) and N-1 x N (down); digits 1..N.
  29: (data: { room_width?: number; room_height?: number; boxes?: boolean; hints: number[][]; right: number[][]; down: number[][] }) =>
    checkUnequalSudoku(data),
  // Joint sudoku: an N x N board (4..9), joint grids N x N-1 and N-1 x N, digits 1..N.
  64: (data: { hints: number[][]; right: number[][]; down: number[][] }) => checkJointSudoku(data),
  // Calc sudoku: unequal sudoku's shapes, plus number grids of the sign grids' shapes,
  // sums 3..2N-1, differences -1..-(N-1), and never a sign and a number in one gap.
  66: (data: Parameters<typeof checkCalcSudoku>[0]) => checkCalcSudoku(data),
  // Framed sudoku: cage walls close cages, and every cage holds exactly one sum, on its
  // first cell in reading order. Mirrors framedSudokuFormatProblems in
  // frontend/src/components/framedSudokuRules.ts.
  65: (data: { hints: number[][]; sums: number[][]; edges: { h: number[][]; v: number[][] } }) =>
    checkFramedSudoku(data),
  // Arrow sudoku: arrows step between neighbouring cells, and no cell is used twice.
  // Mirrors arrowSudokuFormatProblems in frontend/src/components/arrowSudokuRules.ts.
  72: (data: { arrows: number[][][] }) => checkArrowSudoku(data),
  // Chain sudoku: shapes, digits 1..N and the chain format rules.
  53: (data: { hints: number[][]; links: { h: number[][]; v: number[][]; dr: number[][]; dl: number[][] } }) =>
    checkChainSudoku(data),
  // Nonogram
  6: (data: { rowClues: number[][]; colClues: number[][] }) => {
    const { rowClues, colClues } = data;
    // Each line's blocks plus one gap between neighbours must fit in the line.
    const minLength = (clue: number[]) => {
      const blocks = clue.filter((n) => n > 0);
      return blocks.reduce((a, b) => a + b, 0) + Math.max(0, blocks.length - 1);
    };
    const checkFit = (clues: number[][], label: string, length: number) =>
      clues.forEach((clue, i) => {
        if (minLength(clue) > length) {
          throw new Error(
            `Invalid nonogram: ${label} ${i} clue [${clue.join(",")}] needs ${minLength(clue)} cells but the line has ${length}`
          );
        }
      });
    checkFit(rowClues, "row", colClues.length);
    checkFit(colClues, "column", rowClues.length);

    // Rows and columns count the same filled cells, so their clue sums must match.
    const sum = (clues: number[][]) => clues.flat().reduce((a, b) => a + b, 0);
    const rowSum = sum(rowClues);
    const colSum = sum(colClues);
    if (rowSum !== colSum) {
      throw new Error(
        `Invalid nonogram: row clues sum to ${rowSum} but column clues sum to ${colSum}; they must match`
      );
    }
  },
  // Color Nonogram: colors come from the palette, every clue fits its line (a gap only
  // between runs of one color), and rows and columns paint as many cells of each color.
  // Mirrors colorNonogramFormatProblems in the frontend.
  71: (data: ColorNonogramData) => checkColorNonogram(data),
  // Heyawake: the rooms are the board's format, so they must tile the grid exactly —
  // every cell in exactly one room. Editors may hold interim layouts that don't; this
  // keeps one from ever being stored.
  21: (data: RoomTiling) => checkRoomTiling("heyawake", data),
  // Skeleton Puzzle: every word fills one slot, so slots and words must match by length;
  // words are kana (and ー) of 2+ letters; marks sit on cells. Editors block on the same list.
  35: (data: { cells: number[][]; words: { word: string }[]; marks?: { r: number; c: number }[] }) =>
    checkSkeletonPuzzle(data),
  // Number Skeleton: every number fills one slot, so slots and numbers must match by
  // length; entries are 2+ digits. Editors block on the same list.
  69: (data: { cells: number[][]; numbers: string[] }) => checkNumberSkeleton(data),
  // Balloon Box: the grid must be rectangular (the schema already limits values to
  // integers >= -1). Mirrors balloonBoxFormatProblems in the frontend.
  70: (data: { cells: number[][] }) => {
    const cols = data.cells[0]?.length ?? 0;
    if (data.cells.some((row) => row.length !== cols)) {
      throw new Error("Invalid balloon-box: cells must be rectangular");
    }
  },
  // Nurimaze: the symbol grid fixes the size; the walls must fit it and every one must
  // separate two rooms.
  3: (data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }) =>
    checkCellsAndRoomWalls("nurimaze", data),
  // Nuritwin: as nurimaze, with room numbers in the cells.
  9: (data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }) =>
    checkCellsAndRoomWalls("nuritwin", data),
  // Tentaishow: every dot must sit inside the grid (a cell center, interior edge midpoint
  // or interior corner), and no two dots may share a spot.
  20: (data: { width: number; height: number; dots: { dr: number; dc: number }[] }) => {
    const { width, height, dots } = data;
    const seen = new Set<string>();
    for (const { dr, dc } of dots) {
      if (dr > 2 * height - 1 || dc > 2 * width - 1) {
        throw new Error(`Invalid tentaishow: dot at (${dr}, ${dc}) is outside the ${width}x${height} grid`);
      }
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid tentaishow: two dots at (${dr}, ${dc})`);
      seen.add(key);
    }
  },
  // Sinkamino: the arrow trails are the board's format. Each must stay on the grid, step
  // between orthogonal neighbours and never cross a black cell. Editors may hold a
  // half-drawn trail; this keeps one from ever being stored.
  31: (data: { cells: number[][]; arrows: number[][][] }) => {
    const { cells, arrows } = data;
    const rows = cells.length;
    const cols = cells[0].length;
    cells.forEach((row, r) => {
      if (row.length !== cols) {
        throw new Error(`Invalid sinkamino: row ${r + 1} has ${row.length} cells, expected ${cols}`);
      }
    });
    arrows.forEach((trail, i) => {
      trail.forEach(([r, c], j) => {
        if (r >= rows || c >= cols) {
          throw new Error(`Invalid sinkamino: arrow ${i + 1} leaves the ${cols}x${rows} grid at R${r + 1}C${c + 1}`);
        }
        if (cells[r][c] === 1) {
          throw new Error(`Invalid sinkamino: arrow ${i + 1} crosses the black cell R${r + 1}C${c + 1}`);
        }
        if (j > 0) {
          const [pr, pc] = trail[j - 1];
          if (Math.abs(pr - r) + Math.abs(pc - c) !== 1) {
            throw new Error(
              `Invalid sinkamino: arrow ${i + 1} jumps from R${pr + 1}C${pc + 1} to R${r + 1}C${c + 1}`
            );
          }
        }
      });
    });
  },
  // LITS: as norinori, the walls are the board's format.
  15: (data: { grids: { h: number[][]; v: number[][] } }) => {
    const { h, v } = data.grids;
    if (v.length === 0) throw new Error("Invalid LITS: no cells");
    checkRoomWalls("LITS", v.length, v[0].length + 1, h, v);
  },
  // Norinori: the walls are the board's format; every one must separate two rooms. Editors
  // may hold a wall that stops halfway through a room; this keeps one from ever being stored.
  23: (data: { grids: { h: number[][]; v: number[][] } }) => {
    const { h, v } = data.grids;
    const rows = v.length;
    if (rows === 0) throw new Error("Invalid norinori: no cells");
    checkRoomWalls("norinori", rows, v[0].length + 1, h, v);
  },
  // Ripple Effect: the edge grids must fit the cell grid, and every border must separate
  // two rooms. Editors may hold a wall that stops halfway through a room; this keeps one
  // from ever being stored.
  25: (data: { cells: number[][]; edges: { h: number[][]; v: number[][] } }) => {
    const { cells, edges } = data;
    const rows = cells.length;
    const cols = cells[0].length;
    if (!cells.every((line) => line.length === cols)) {
      throw new Error("Invalid ripple effect: cells rows differ in length");
    }
    checkRoomWalls("ripple effect", rows, cols, edges.h, edges.v);
  },
  // Zebra Rope: ropes stay on the grid, step between 8-neighbours and never revisit a
  // cell; circles sit on interior grid lines (never a cell centre), one per spot. Editors
  // may hold a half-drawn rope; this keeps one from ever being stored.
  36: (data: { width: number; height: number; ropes: number[][][]; circles: { dr: number; dc: number }[] }) => {
    const { width, height, ropes, circles } = data;
    ropes.forEach((rope, i) => {
      const seen = new Set<string>();
      rope.forEach(([r, c], j) => {
        if (r >= height || c >= width) {
          throw new Error(`Invalid zebra rope: rope ${i + 1} leaves the ${width}x${height} grid at R${r + 1}C${c + 1}`);
        }
        const key = `${r},${c}`;
        if (seen.has(key)) throw new Error(`Invalid zebra rope: rope ${i + 1} passes R${r + 1}C${c + 1} twice`);
        seen.add(key);
        if (j > 0) {
          const [pr, pc] = rope[j - 1];
          if (Math.max(Math.abs(pr - r), Math.abs(pc - c)) !== 1) {
            throw new Error(`Invalid zebra rope: rope ${i + 1} jumps from R${pr + 1}C${pc + 1} to R${r + 1}C${c + 1}`);
          }
        }
      });
    });
    const seen = new Set<string>();
    for (const { dr, dc } of circles) {
      if (dr > 2 * height - 1 || dc > 2 * width - 1) {
        throw new Error(`Invalid zebra rope: circle at (${dr},${dc}) is outside the ${width}x${height} grid`);
      }
      if (dr % 2 === 1 && dc % 2 === 1) {
        throw new Error(`Invalid zebra rope: circle at (${dr},${dc}) is at a cell center; circles sit on grid lines`);
      }
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid zebra rope: two circles at (${dr},${dc})`);
      seen.add(key);
    }
  },
  // Whimsical Knight: the gray grid fits between the dots; circles sit on a dot or an
  // orthogonal midpoint, squares on a dot, all inside the lattice, one clue per point.
  37: (data: {
    rows: number;
    cols: number;
    gray: number[][];
    circles: { dr: number; dc: number }[];
    squares: { dr: number; dc: number }[];
  }) => {
    const { rows, cols, gray, circles, squares } = data;
    if (gray.length !== rows - 1 || gray.some((row) => row.length !== cols - 1)) {
      throw new Error(`Invalid whimsical knight: gray must be ${rows - 1}x${cols - 1} for a ${cols}x${rows} lattice`);
    }
    const seen = new Set<string>();
    const place = (kind: string, { dr, dc }: { dr: number; dc: number }) => {
      if (dr > 2 * (rows - 1) || dc > 2 * (cols - 1)) {
        throw new Error(`Invalid whimsical knight: ${kind} at (${dr},${dc}) is outside the ${cols}x${rows} lattice`);
      }
      if (dr % 2 === 1 && dc % 2 === 1) {
        throw new Error(`Invalid whimsical knight: ${kind} at (${dr},${dc}) is in a cell, not on a dot or midpoint`);
      }
      if (kind === "square" && (dr % 2 === 1 || dc % 2 === 1)) {
        throw new Error(`Invalid whimsical knight: square at (${dr},${dc}) is not on a dot`);
      }
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid whimsical knight: two clues at (${dr},${dc})`);
      seen.add(key);
    };
    circles.forEach((p) => place("circle", p));
    squares.forEach((p) => place("square", p));
  },
  // Omino Tree: numbers fill the rows x cols grid; every arrow starts and ends inside it,
  // and no two arrows share an edge.
  38: (data: { rows: number; cols: number; numbers: number[][]; arrows: { r: number; c: number; dir: string }[] }) => {
    const { rows, cols, numbers, arrows } = data;
    if (numbers.length !== rows || numbers.some((row) => row.length !== cols)) {
      throw new Error(`Invalid omino tree: numbers must be ${rows}x${cols}`);
    }
    const step: Record<string, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
    const seen = new Set<string>();
    for (const { r, c, dir } of arrows) {
      const [dr, dc] = step[dir];
      const r2 = r + dr;
      const c2 = c + dc;
      if (r >= rows || c >= cols || r2 < 0 || r2 >= rows || c2 < 0 || c2 >= cols) {
        throw new Error(`Invalid omino tree: arrow ${dir} from (${r},${c}) leaves the ${cols}x${rows} grid`);
      }
      const key = `${Math.min(r, r2)},${Math.min(c, c2)},${dr === 0 ? "v" : "h"}`;
      if (seen.has(key)) throw new Error(`Invalid omino tree: two arrows on the edge at (${r},${c}) ${dir}`);
      seen.add(key);
    }
  },
  // Minus Room: cells fit rows x cols with givens in 1..max; walls fit and every wall
  // separates two rooms; circles sit on an edge between two cells, one per edge, with a
  // difference below max.
  39: (data: {
    rows: number;
    cols: number;
    max: number;
    cells: number[][];
    edges: { h: number[][]; v: number[][] };
    circles: { dr: number; dc: number; value: number }[];
  }) => {
    const { rows, cols, max, cells, edges, circles } = data;
    if (cells.length !== rows || cells.some((row) => row.length !== cols)) {
      throw new Error(`Invalid minus room: cells must be ${rows}x${cols}`);
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (cells[r][c] > max) throw new Error(`Invalid minus room: given ${cells[r][c]} at (${r},${c}) is above ${max}`);
      }
    }
    checkRoomWalls("minus room", rows, cols, edges.h, edges.v);
    const seen = new Set<string>();
    for (const { dr, dc, value } of circles) {
      if ((dr + dc) % 2 !== 1 || dr > 2 * (rows - 1) || dc > 2 * (cols - 1)) {
        throw new Error(`Invalid minus room: circle at (${dr},${dc}) is not on an edge between two cells`);
      }
      if (value > max - 1) throw new Error(`Invalid minus room: circle ${value} at (${dr},${dc}) is ${max} or more`);
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid minus room: two circles at (${dr},${dc})`);
      seen.add(key);
    }
  },
  // Tile Paint: walls fit the grid; a wall between two tile cells must separate two tiles
  // (edges beside a clue cell are ignored); every clue number has a run of tile cells.
  // Mirrors tilePaintFormatProblems in frontend/src/components/tilePaintRules.ts.
  40: (data: TilePaintCanonData) => checkTilePaint(data),
  // Country Road: walls fit the cells and every wall separates two rooms; a room holds at
  // most one number. Mirrors countryRoadFormatProblems in
  // frontend/src/components/countryRoadRules.ts.
  41: (data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }) => checkOneNumberRooms("country road", data),
  // Dumbbell: Country Road's board — walls fit the cells and close rooms, a room holds at
  // most one number. Mirrors dumbbellFormatProblems in frontend/src/components/dumbbellRules.ts.
  57: (data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }) => checkOneNumberRooms("dumbbell", data),
  // Zigzag Sudoku: every wall separates two rooms, and the walls make exactly nine rooms of
  // nine cells. Mirrors zigzagSudokuFormatProblems in
  // frontend/src/components/zigzagSudokuRules.ts.
  52: (data: { hints: number[][]; edges: { h: number[][]; v: number[][] } }) => {
    const { h, v } = data.edges;
    checkRoomWalls("zigzag sudoku", 9, 9, h, v);
    const room = roomIds(9, 9, h, v);
    const sizes = new Map<number, number>();
    for (const line of room) for (const id of line) sizes.set(id, (sizes.get(id) ?? 0) + 1);
    if (sizes.size !== 9 || [...sizes.values()].some((n) => n !== 9)) {
      throw new Error(
        `Invalid zigzag sudoku: the walls must make 9 rooms of 9 cells (got room sizes ${[...sizes.values()].join(", ")})`
      );
    }
  },
  // Nikuzuke: a rectangular clue grid; skeleton paths of 8-way steps on the board, no
  // segment twice, no skeleton crossing itself or passing through two clues. Mirrors
  // nikuzukeFormatProblems in frontend/src/components/nikuzukeRules.ts.
  54: (data: { cells: number[][]; skeletons: number[][][] }) => checkNikuzuke(data),
  // Heyamaru: Heyawake's rooms; a clue counts circles (○ 1, ◎ 2), so at most twice the room.
  55: (data: RoomTiling) => checkHeyamaru(data),
  // Ore Dango: lines are straight between circles, skewers don't branch or loop and carry
  // one number at most. Mirrors oreDangoFormatProblems in frontend/src/components/oreDangoRules.ts.
  58: (data: { circles: number[][]; clues: number[][]; links: number[][] }) => checkOreDango(data),
  // Dot Plate: the dot grid is rectangular, the given lines fit it, no dot on a corner or
  // with more than 3 lines. Mirrors dotPlateFormatProblems in
  // frontend/src/components/dotPlateRules.ts.
  59: (data: { dots: number[][]; grids: { h: number[][]; v: number[][] } }) => checkDotPlate(data),
  // Staring Arrows 2: a rectangular grid, no number larger than its white neighbours.
  // Mirrors staringArrows2FormatProblems in frontend/src/components/staringArrows2Rules.ts.
  60: (data: { cells: number[][] }) => checkStaringArrows2(data),
  // Fake Arrow: walls close rooms and every room holds an arrow (its one wrong arrow). Mirrors fakeArrowFormatProblems in
  // frontend/src/components/fakeArrowRules.ts.
  61: (data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }) => checkFakeArrow(data),
  62: (data: Parameters<typeof checkBlockKakuro>[0]) => checkBlockKakuro(data),
  // Chain Block: the clue grid is rectangular. Mirrors chainBlockFormatProblems in
  // frontend/src/components/chainBlockRules.ts.
  51: (data: { cells: number[][] }) => {
    const cols = data.cells[0].length;
    if (data.cells.some((row) => row.length !== cols)) {
      throw new Error("Invalid chain block: cells must be rectangular");
    }
  },
  // Kurodoko: the clue grid is rectangular. Mirrors kurodokoFormatProblems in
  // frontend/src/components/kurodokoRules.ts.
  73: (data: { cells: number[][] }) => {
    const cols = data.cells[0].length;
    if (data.cells.some((row) => row.length !== cols)) {
      throw new Error("Invalid kurodoko: cells must be rectangular");
    }
  },
  // Sukoro: the grid is rectangular. Mirrors sukoroFormatProblems in
  // frontend/src/components/sukoroRules.ts.
  74: (data: { cells: number[][] }) => {
    const cols = data.cells[0].length;
    if (data.cells.some((row) => row.length !== cols)) {
      throw new Error("Invalid sukoro: cells must be rectangular");
    }
  },
  // Yajisan-Kazusan: the clue grid is rectangular. Mirrors yajisanKazusanFormatProblems in
  // frontend/src/components/yajisanKazusanRules.ts.
  75: (data: { cells: unknown[][] }) => {
    const cols = data.cells[0].length;
    if (data.cells.some((row) => row.length !== cols)) {
      throw new Error("Invalid yajisan-kazusan: cells must be rectangular");
    }
  },
  // Middle Loop: every dot is inside the board, in a cell's centre or on the line between two
  // cells, one per place. Mirrors middleLoopFormatProblems in
  // frontend/src/components/middleLoopRules.ts.
  76: (data: { width: number; height: number; dots: { dr: number; dc: number }[] }) => {
    const seen = new Set<string>();
    for (const { dr, dc } of data.dots) {
      const key = `${dr},${dc}`;
      if (dr > 2 * data.height - 1 || dc > 2 * data.width - 1) {
        throw new Error(`Invalid middle-loop: dot at (${key}) is outside the ${data.width}x${data.height} grid`);
      }
      if (dr % 2 === 0 && dc % 2 === 0) throw new Error(`Invalid middle-loop: dot at (${key}) is on a grid corner`);
      if (seen.has(key)) throw new Error(`Invalid middle-loop: two dots at (${key})`);
      seen.add(key);
    }
  },
  // Dotchi Loop: walls fit the cells and every wall separates two rooms. Mirrors
  // dotchiLoopFormatProblems in frontend/src/components/dotchiLoopRules.ts.
  77: (data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }) => checkCellsAndRoomWalls("dotchi-loop", data),
  // Kinkonkan: clue lists and walls fit one grid, every wall separates two rooms, and each
  // letter stands at exactly two places with one number. Mirrors kinkonkanFormatProblems in
  // frontend/src/components/kinkonkanRules.ts.
  78: checkKinkonkan,
  // Icebarn: the arrows fit the cells, and IN and OUT are two places on the border. Mirrors
  // icebarnFormatProblems in frontend/src/components/icebarnRules.ts.
  79: checkIcebarn,
  // Yajilix: the clue grid is rectangular. Mirrors yajilixFormatProblems in
  // frontend/src/components/yajilixRules.ts.
  46: (data: { cells: unknown[][] }) => {
    const cols = data.cells[0].length;
    if (data.cells.some((row) => row.length !== cols)) {
      throw new Error("Invalid yajilix: cells must be rectangular");
    }
  },
  // Majority Yajilix: the clue grid is rectangular. Mirrors majorityYajilixFormatProblems in
  // frontend/src/components/majorityYajilixRules.ts.
  47: (data: { cells: unknown[][] }) => {
    const cols = data.cells[0].length;
    if (data.cells.some((row) => row.length !== cols)) {
      throw new Error("Invalid majority yajilix: cells must be rectangular");
    }
  },
  // Kuralin: every circle must sit on an interior grid line (edge midpoint or corner,
  // never a cell center), and no two circles may share a spot.
  28: (data: { width: number; height: number; circles: { dr: number; dc: number }[] }) => {
    const { width, height, circles } = data;
    const seen = new Set<string>();
    for (const { dr, dc } of circles) {
      if (dr > 2 * height - 1 || dc > 2 * width - 1) {
        throw new Error(`Invalid kuralin: circle at (${dr},${dc}) is outside the ${width}x${height} grid`);
      }
      if (dr % 2 === 1 && dc % 2 === 1) {
        throw new Error(`Invalid kuralin: circle at (${dr},${dc}) is at a cell center; circles sit on grid lines`);
      }
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid kuralin: two circles at (${dr},${dc})`);
      seen.add(key);
    }
  },
  // Half-Full Paint: walls fit the grid and every wall separates two rooms; circles sit on
  // grid lines inside the board, one per spot. Mirrors halfFullPaintFormatProblems in
  // frontend/src/components/halfFullPaintRules.ts.
  48: (data: {
    width: number;
    height: number;
    grids: { h: number[][]; v: number[][] };
    circles: { dr: number; dc: number }[];
  }) => {
    const { width, height, grids, circles } = data;
    checkRoomWalls("half-full paint", height, width, grids.h, grids.v);
    const seen = new Set<string>();
    for (const { dr, dc } of circles) {
      if (dr > 2 * height - 1 || dc > 2 * width - 1) {
        throw new Error(`Invalid half-full paint: circle at (${dr},${dc}) is outside the ${width}x${height} grid`);
      }
      if (dr % 2 === 1 && dc % 2 === 1) {
        throw new Error(`Invalid half-full paint: circle at (${dr},${dc}) is at a cell centre; circles sit on grid lines`);
      }
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid half-full paint: two circles at (${dr},${dc})`);
      seen.add(key);
    }
  },
  // Melon Pie: circles sit on the lattice's points, one per point. Mirrors
  // melonPieFormatProblems in frontend/src/components/melonPieRules.ts.
  49: (data: { width: number; height: number; circles: { r: number; c: number }[] }) => {
    const { width, height, circles } = data;
    const seen = new Set<string>();
    for (const { r, c } of circles) {
      if (r > height || c > width) {
        throw new Error(`Invalid melon pie: circle at (${r},${c}) is off the ${width}x${height} lattice`);
      }
      const key = `${r},${c}`;
      if (seen.has(key)) throw new Error(`Invalid melon pie: two circles at (${r},${c})`);
      seen.add(key);
    }
  },
  // Tetro Chain K: circles sit on grid lines inside the board, one per spot. Mirrors
  // tetroChainKFormatProblems in frontend/src/components/tetroChainKRules.ts.
  50: (data: { width: number; height: number; circles: { dr: number; dc: number }[] }) => {
    const { width, height, circles } = data;
    const seen = new Set<string>();
    for (const { dr, dc } of circles) {
      if (dr > 2 * height - 1 || dc > 2 * width - 1) {
        throw new Error(`Invalid tetro chain k: circle at (${dr},${dc}) is outside the ${width}x${height} grid`);
      }
      if (dr % 2 === 1 && dc % 2 === 1) {
        throw new Error(`Invalid tetro chain k: circle at (${dr},${dc}) is at a cell centre; circles sit on grid lines`);
      }
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid tetro chain k: two circles at (${dr},${dc})`);
      seen.add(key);
    }
  },
  // Three-way Road: every ▽ is a cell of the board, listed once; circles sit on grid lines
  // inside the board, one per spot. Mirrors threeWayRoadFormatProblems in
  // frontend/src/components/threeWayRoadRules.ts.
  56: (data: { width: number; height: number; triangles: number[][]; circles: { dr: number; dc: number }[] }) => {
    const { width, height, triangles, circles } = data;
    const cells = new Set<string>();
    for (const [r, c] of triangles) {
      if (r >= height || c >= width) {
        throw new Error(`Invalid three-way road: triangle at R${r + 1}C${c + 1} is outside the ${width}x${height} grid`);
      }
      const key = `${r},${c}`;
      if (cells.has(key)) throw new Error(`Invalid three-way road: two triangles at R${r + 1}C${c + 1}`);
      cells.add(key);
    }
    const seen = new Set<string>();
    for (const { dr, dc } of circles) {
      if (dr > 2 * height - 1 || dc > 2 * width - 1) {
        throw new Error(`Invalid three-way road: circle at (${dr},${dc}) is outside the ${width}x${height} grid`);
      }
      if (dr % 2 === 1 && dc % 2 === 1) {
        throw new Error(`Invalid three-way road: circle at (${dr},${dc}) is at a cell centre; circles sit on grid lines`);
      }
      const key = `${dr},${dc}`;
      if (seen.has(key)) throw new Error(`Invalid three-way road: two circles at (${dr},${dc})`);
      seen.add(key);
    }
  },
  // Picturesque Maze: wall arrays fit the grid, the openings are two different border
  // cells, a route joins them, and the shortest route is unique. Mirrors
  // picturesqueMazeFormatProblems in frontend/src/components/picturesqueMazeRules.ts.
  44: (data: MazeCanonData) => checkPicturesqueMaze(data),
  // Irregular Nonogram: the mask fits the bounding box, every clue names a piece (segment)
  // of the board, no piece has two clues, a clue fits its piece, and no clue block overlaps
  // the board or another block. Mirrors irregularNonogramFormatProblems in
  // frontend/src/components/irregularNonogramRules.ts.
  45: (data: IrregularNonogramData) => checkIrregularNonogram(data),
  // Mannequin Gate 2: every line's cells are on the board, consecutive cells are
  // 8-neighbours, no line visits a cell twice, and no two lines share a step (a photo
  // can't tell them apart). Mirrors formatProblems in mannequinGate2Rules.ts.
  43: (data: { rows: number; cols: number; lines: number[][][] }) => {
    const { rows, cols, lines } = data;
    const at = (r: number, c: number) => `R${r + 1}C${c + 1}`;
    const steps = new Map<string, number>();
    lines.forEach((line, i) => {
      const seen = new Set<string>();
      line.forEach(([r, c], k) => {
        if (r >= rows || c >= cols) throw new Error(`Invalid mannequin gate 2: line ${i + 1} leaves the board at ${at(r, c)}`);
        const key = `${r},${c}`;
        if (seen.has(key)) throw new Error(`Invalid mannequin gate 2: line ${i + 1} visits ${at(r, c)} twice`);
        seen.add(key);
        if (k === 0) return;
        const [pr, pc] = line[k - 1];
        if (Math.max(Math.abs(r - pr), Math.abs(c - pc)) !== 1) {
          throw new Error(`Invalid mannequin gate 2: line ${i + 1} jumps from ${at(pr, pc)} to ${at(r, c)}`);
        }
        const step = [`${pr},${pc}`, key].sort().join("|");
        const other = steps.get(step);
        if (other !== undefined && other !== i) {
          throw new Error(`Invalid mannequin gate 2: lines ${other + 1} and ${i + 1} share the step ${at(pr, pc)}-${at(r, c)}`);
        }
        steps.set(step, i);
      });
    });
  },
};

/** A Country Road board: walls fit the cells and close rooms; a room holds at most one number. */
function checkOneNumberRooms(name: string, data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }): void {
  checkCellsAndRoomWalls(name, data);
  const { cells, grids } = data;
  const rows = cells.length;
  const cols = cells[0].length;
  const room = roomIds(rows, cols, grids.h, grids.v);
  const numbered = new Map<number, string>();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (cells[r][c] <= 0) continue;
      const prev = numbered.get(room[r][c]);
      if (prev) throw new Error(`Invalid ${name}: two numbers in one room (${prev} and R${r + 1}C${c + 1})`);
      numbered.set(room[r][c], `R${r + 1}C${c + 1}`);
    }
  }
}

function checkFakeArrow(data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }): void {
  checkCellsAndRoomWalls("fake arrow", data);
  const { cells, grids } = data;
  const rows = cells.length;
  const cols = cells[0].length;
  if (rows < 2 || cols < 2) throw new Error("Invalid fake arrow: the board must be at least 2x2");
  const room = roomIds(rows, cols, grids.h, grids.v);
  const armed = new Set<number>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (cells[r][c] > 0) armed.add(room[r][c]);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!armed.has(room[r][c])) throw new Error(`Invalid fake arrow: the room at R${r + 1}C${c + 1} has no arrow`);
    }
  }
}

interface IcebarnOpeningData {
  side: string;
  index: number;
}

function checkIcebarn(data: {
  cells: number[][];
  arrows: { h: number[][]; v: number[][] };
  in: IcebarnOpeningData;
  out: IcebarnOpeningData;
}): void {
  const { cells, arrows } = data;
  const [rows, cols] = [cells.length, cells[0].length];
  const fits = (g: number[][], h: number, w: number) => g.length === h && g.every((row) => row.length === w);
  if (!fits(cells, rows, cols)) throw new Error("Invalid icebarn: rows of cells differ in length");
  if (!fits(arrows.h, rows, cols - 1) || !fits(arrows.v, rows - 1, cols)) {
    throw new Error(`Invalid icebarn: arrows don't match the ${cols}x${rows} grid`);
  }
  for (const key of ["in", "out"] as const) {
    const { side, index } = data[key];
    if (index >= (side === "top" || side === "bottom" ? cols : rows)) {
      throw new Error(`Invalid icebarn: ${key.toUpperCase()} is off the board`);
    }
  }
  if (data.in.side === data.out.side && data.in.index === data.out.index) {
    throw new Error("Invalid icebarn: IN and OUT are at the same place");
  }
}

/** A `{ cells, grids: { h, v } }` board: the cells must be a rectangle the walls fit. */
function checkKinkonkan({ grids, clues }: KinkonkanCanonData): void {
  const rows = clues.left.length;
  const cols = clues.top.length;
  if (clues.right.length !== rows || clues.bottom.length !== cols) {
    throw new Error("Invalid kinkonkan: clues on opposite sides differ in length");
  }
  checkRoomWalls("kinkonkan", rows, cols, grids.h, grids.v);
  const byLetter = new Map<string, string[]>();
  for (const clue of [...clues.top, ...clues.right, ...clues.bottom, ...clues.left]) {
    if (clue !== "") byLetter.set(clue[0], [...(byLetter.get(clue[0]) ?? []), clue]);
  }
  for (const [letter, found] of byLetter) {
    if (found.length !== 2) {
      throw new Error(`Invalid kinkonkan: letter ${letter} appears ${found.length} times, expected 2`);
    }
    if (Number(found[0].slice(1)) !== Number(found[1].slice(1))) {
      throw new Error(`Invalid kinkonkan: letter ${letter} has two numbers (${found.join(" and ")})`);
    }
  }
}

interface KinkonkanCanonData {
  grids: { h: number[][]; v: number[][] };
  clues: { top: string[]; right: string[]; bottom: string[]; left: string[] };
}

function checkCellsAndRoomWalls(
  name: string,
  data: { cells: number[][]; grids: { h: number[][]; v: number[][] } }
): void {
  const { cells, grids } = data;
  const cols = cells[0].length;
  if (cols === 0 || !cells.every((line) => line.length === cols)) {
    throw new Error(`Invalid ${name}: cells rows must be non-empty and equal in length`);
  }
  checkRoomWalls(name, cells.length, cols, grids.h, grids.v);
}

/**
 * The wall grids of a rooms-by-walls board — h: (rows-1) x cols, the wall under each cell;
 * v: rows x (cols-1), the wall right of it (1 = wall) — must fit the grid, and every wall
 * must separate two rooms (a wall that stops halfway through a room isn't a layout).
 */
function checkRoomWalls(name: string, rows: number, cols: number, h: number[][], v: number[][]): void {
  const fits = (grid: number[][], height: number, width: number) =>
    grid.length === height && grid.every((line) => line.length === width);
  if (!fits(h, rows - 1, cols) || !fits(v, rows, cols - 1)) {
    throw new Error(`Invalid ${name}: walls don't match the ${cols}x${rows} grid`);
  }
  const room = roomIds(rows, cols, h, v);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const inside =
        (r < rows - 1 && h[r][c] === 1 && room[r][c] === room[r + 1][c]) ||
        (c < cols - 1 && v[r][c] === 1 && room[r][c] === room[r][c + 1]);
      if (inside) {
        throw new Error(`Invalid ${name}: a wall at R${r + 1}C${c + 1} doesn't close off a room`);
      }
    }
  }
}

// Kana a Skeleton Puzzle word may hold: hiragana, katakana (small ones included), ー and the
// iteration marks. Mirrors KANA in frontend/src/components/skeletonPuzzleRules.ts.
const SKELETON_KANA = /^[\u3041-\u3096\u309D\u309E\u30A1-\u30FA\u30FC-\u30FE]+$/;

function checkSkeletonPuzzle(data: { cells: number[][]; words: { word: string }[]; marks?: { r: number; c: number }[] }): void {
  const { cells, words } = data;
  const cols = cells[0]?.length ?? 0;
  if (cells.some((row) => row.length !== cols)) {
    throw new Error("Invalid skeleton-puzzle: cells must be rectangular");
  }
  const isCell = (r: number, c: number) => cells[r]?.[c] === 1;
  const slots = slotLengths(cells);
  const wordLengths = new Map<number, number>();
  words.forEach(({ word }, i) => {
    if (!SKELETON_KANA.test(word)) {
      throw new Error(`Invalid skeleton-puzzle: word ${i + 1} "${word}" must be kana (and ー) only`);
    }
    const len = [...word].length;
    if (len < 2) throw new Error(`Invalid skeleton-puzzle: word ${i + 1} "${word}" is under 2 letters`);
    wordLengths.set(len, (wordLengths.get(len) ?? 0) + 1);
  });
  for (const len of new Set([...slots.keys(), ...wordLengths.keys()])) {
    const s = slots.get(len) ?? 0;
    const w = wordLengths.get(len) ?? 0;
    if (s !== w) {
      throw new Error(`Invalid skeleton-puzzle: ${s} slot${s === 1 ? "" : "s"} of length ${len} but ${w} word${w === 1 ? "" : "s"} of ${len} letter${len === 1 ? "" : "s"}`);
    }
  }
  for (const m of data.marks ?? []) {
    if (!isCell(m.r, m.c)) throw new Error(`Invalid skeleton-puzzle: mark at R${m.r + 1}C${m.c + 1} is not on a cell`);
  }
}

/** Lengths of the maximal across and down runs of 2+ cells (Skeleton Puzzle, Number Skeleton). */
function slotLengths(cells: number[][]): Map<number, number> {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const isCell = (r: number, c: number) => cells[r]?.[c] === 1;
  const slots = new Map<number, number>();
  const count = (len: number) => {
    if (len >= 2) slots.set(len, (slots.get(len) ?? 0) + 1);
  };
  for (let r = 0; r < rows; r++) {
    let run = 0;
    for (let c = 0; c <= cols; c++) {
      if (c < cols && isCell(r, c)) run++;
      else { count(run); run = 0; }
    }
  }
  for (let c = 0; c < cols; c++) {
    let run = 0;
    for (let r = 0; r <= rows; r++) {
      if (r < rows && isCell(r, c)) run++;
      else { count(run); run = 0; }
    }
  }
  return slots;
}

function checkNumberSkeleton(data: { cells: number[][]; numbers: string[] }): void {
  const { cells, numbers } = data;
  const cols = cells[0]?.length ?? 0;
  if (cells.some((row) => row.length !== cols)) {
    throw new Error("Invalid number-skeleton: cells must be rectangular");
  }
  const slots = slotLengths(cells);
  const lengths = new Map<number, number>();
  numbers.forEach((n, i) => {
    if (!/^[0-9]+$/.test(n)) throw new Error(`Invalid number-skeleton: number ${i + 1} "${n}" must be digits only`);
    if (n.length < 2) throw new Error(`Invalid number-skeleton: number ${i + 1} "${n}" is under 2 digits`);
    lengths.set(n.length, (lengths.get(n.length) ?? 0) + 1);
  });
  for (const len of [...new Set([...slots.keys(), ...lengths.keys()])].sort((a, b) => a - b)) {
    const s = slots.get(len) ?? 0;
    const w = lengths.get(len) ?? 0;
    if (s !== w) {
      throw new Error(`Invalid number-skeleton: ${s} slot${s === 1 ? "" : "s"} of length ${len} but ${w} number${w === 1 ? "" : "s"} of ${len} digit${len === 1 ? "" : "s"}`);
    }
  }
}

type TilePaintClue = { right: number | null; down: number | null } | null;
type TilePaintCanonData = { cells: TilePaintClue[][]; grids: { h: number[][]; v: number[][] } };

function checkTilePaint(data: TilePaintCanonData): void {
  const { cells, grids } = data;
  const rows = cells.length;
  const cols = cells[0].length;
  if (cells.some((row) => row.length !== cols)) {
    throw new Error("Invalid tile paint: cells rows differ in length");
  }
  const fits = (grid: number[][], height: number, width: number) =>
    grid.length === height && grid.every((line) => line.length === width);
  if (!fits(grids.h, rows - 1, cols) || !fits(grids.v, rows, cols - 1)) {
    throw new Error(`Invalid tile paint: walls don't match the ${cols}x${rows} grid`);
  }
  const isTile = (r: number, c: number) => r < rows && c < cols && cells[r][c] === null;
  // Tiles: tile cells joined across open edges.
  const tile = Array.from({ length: rows }, () => Array<number>(cols).fill(-1));
  let next = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isTile(r, c) || tile[r][c] >= 0) continue;
      tile[r][c] = next;
      const stack: [number, number][] = [[r, c]];
      while (stack.length > 0) {
        const [cr, cc] = stack.pop()!;
        const open: [number, number, boolean][] = [
          [cr - 1, cc, cr > 0 && grids.h[cr - 1][cc] === 0],
          [cr + 1, cc, cr < rows - 1 && grids.h[cr][cc] === 0],
          [cr, cc - 1, cc > 0 && grids.v[cr][cc - 1] === 0],
          [cr, cc + 1, cc < cols - 1 && grids.v[cr][cc] === 0],
        ];
        for (const [nr, nc, passable] of open) {
          if (passable && isTile(nr, nc) && tile[nr][nc] < 0) {
            tile[nr][nc] = next;
            stack.push([nr, nc]);
          }
        }
      }
      next++;
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const inside =
        (isTile(r, c) && isTile(r + 1, c) && grids.h[r][c] === 1 && tile[r][c] === tile[r + 1][c]) ||
        (isTile(r, c) && isTile(r, c + 1) && grids.v[r][c] === 1 && tile[r][c] === tile[r][c + 1]);
      if (inside) throw new Error(`Invalid tile paint: a wall at R${r + 1}C${c + 1} doesn't close off a tile`);
      const clue = cells[r][c];
      if (clue?.right != null && !isTile(r, c + 1)) {
        throw new Error(`Invalid tile paint: the right clue at R${r + 1}C${c + 1} has no cells to count`);
      }
      if (clue?.down != null && !isTile(r + 1, c)) {
        throw new Error(`Invalid tile paint: the down clue at R${r + 1}C${c + 1} has no cells to count`);
      }
    }
  }
}

function checkArrowSudoku(data: { arrows: number[][][] }): void {
  const owner = new Map<string, number>();
  data.arrows.forEach((arrow, i) => {
    arrow.forEach(([r, c], j) => {
      const at = `R${r + 1}C${c + 1}`;
      if (j > 0) {
        const [pr, pc] = arrow[j - 1];
        if (Math.max(Math.abs(pr - r), Math.abs(pc - c)) !== 1) {
          throw new Error(`Invalid arrow sudoku: arrow ${i + 1} jumps from R${pr + 1}C${pc + 1} to ${at}`);
        }
      }
      const other = owner.get(at);
      if (other === i) throw new Error(`Invalid arrow sudoku: arrow ${i + 1} visits ${at} twice`);
      if (other !== undefined) throw new Error(`Invalid arrow sudoku: arrows ${other + 1} and ${i + 1} share ${at}`);
      owner.set(at, i);
    });
  });
}

/** Room id of every cell: cells joined across edges without a wall (h / v as in checkRoomWalls). */
function checkFramedSudoku(data: { sums: number[][]; edges: { h: number[][]; v: number[][] } }): void {
  const { h, v } = data.edges;
  checkRoomWalls("framed sudoku", 9, 9, h, v);
  const cage = roomIds(9, 9, h, v);
  const first = new Map<number, [number, number]>();
  const sums = new Map<number, number>();
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const id = cage[r][c];
      if (!first.has(id)) first.set(id, [r, c]);
      if (data.sums[r][c] > 0) sums.set(id, (sums.get(id) ?? 0) + 1);
    }
  }
  for (const [id, [r, c]] of first) {
    const at = `R${r + 1}C${c + 1}`;
    const count = sums.get(id) ?? 0;
    if (count === 0) throw new Error(`Invalid framed sudoku: the cage at ${at} has no sum`);
    if (count > 1) throw new Error(`Invalid framed sudoku: the cage at ${at} has ${count} sums`);
    if (data.sums[r][c] === 0) {
      throw new Error(`Invalid framed sudoku: the cage at ${at} must carry its sum on its first cell (${at})`);
    }
  }
}

function roomIds(rows: number, cols: number, h: number[][], v: number[][]): number[][] {
  const room = Array.from({ length: rows }, () => Array<number>(cols).fill(-1));
  let next = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (room[r][c] >= 0) continue;
      room[r][c] = next;
      const stack: [number, number][] = [[r, c]];
      while (stack.length > 0) {
        const [cr, cc] = stack.pop()!;
        const open: [number, number, boolean][] = [
          [cr - 1, cc, cr > 0 && h[cr - 1][cc] === 0],
          [cr + 1, cc, cr < rows - 1 && h[cr][cc] === 0],
          [cr, cc - 1, cc > 0 && v[cr][cc - 1] === 0],
          [cr, cc + 1, cc < cols - 1 && v[cr][cc] === 0],
        ];
        for (const [nr, nc, passable] of open) {
          if (passable && room[nr][nc] < 0) {
            room[nr][nc] = next;
            stack.push([nr, nc]);
          }
        }
      }
      next++;
    }
  }
  return room;
}

interface MazeOpening { side: "top" | "bottom" | "left" | "right"; index: number }
interface MazeCanonData {
  width: number;
  height: number;
  walls: { h: number[][]; v: number[][] };
  entrance: MazeOpening;
  exit: MazeOpening;
}

function mazeOpeningCell(o: MazeOpening, width: number, height: number): [number, number] | null {
  const limit = o.side === "top" || o.side === "bottom" ? width : height;
  if (o.index >= limit) return null;
  switch (o.side) {
    case "top": return [0, o.index];
    case "bottom": return [height - 1, o.index];
    case "left": return [o.index, 0];
    case "right": return [o.index, width - 1];
  }
}

function checkPicturesqueMaze(data: MazeCanonData): void {
  const { width, height, walls, entrance, exit } = data;
  const fail = (msg: string) => { throw new Error(`Invalid picturesque maze: ${msg}`); };
  if (walls.h.length !== height - 1 || walls.h.some((row) => row.length !== width)) {
    fail(`walls.h must be ${height - 1} x ${width}`);
  }
  if (walls.v.length !== height || walls.v.some((row) => row.length !== width - 1)) {
    fail(`walls.v must be ${height} x ${width - 1}`);
  }
  const start = mazeOpeningCell(entrance, width, height);
  const goal = mazeOpeningCell(exit, width, height);
  if (!start) fail(`entrance ${entrance.side} ${entrance.index} is off the board`);
  if (!goal) fail(`exit ${exit.side} ${exit.index} is off the board`);
  if (entrance.side === exit.side && entrance.index === exit.index) fail("entrance and exit are the same opening");
  // BFS from the entrance, counting shortest routes (capped at 2).
  const n = width * height;
  const dist = new Array<number>(n).fill(-1);
  const ways = new Array<number>(n).fill(0);
  const s = start![0] * width + start![1];
  dist[s] = 0;
  ways[s] = 1;
  const queue = [s];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const r = Math.floor(cur / width);
    const c = cur % width;
    const next: number[] = [];
    if (r > 0 && !walls.h[r - 1][c]) next.push(cur - width);
    if (r < height - 1 && !walls.h[r][c]) next.push(cur + width);
    if (c > 0 && !walls.v[r][c - 1]) next.push(cur - 1);
    if (c < width - 1 && !walls.v[r][c]) next.push(cur + 1);
    for (const nb of next) {
      if (dist[nb] < 0) {
        dist[nb] = dist[cur] + 1;
        queue.push(nb);
      }
      if (dist[nb] === dist[cur] + 1) ways[nb] = Math.min(2, ways[nb] + ways[cur]);
    }
  }
  const g = goal![0] * width + goal![1];
  if (dist[g] < 0) fail("no route from the entrance to the exit");
  if (ways[g] > 1) fail("the shortest route is not unique");
}

interface ColorNonogramData {
  palette: string[];
  rowClues: { count: number; color: number }[][];
  colClues: { count: number; color: number }[][];
}

function checkColorNonogram({ palette, rowClues, colClues }: ColorNonogramData): void {
  const totals = (clues: ColorNonogramData["rowClues"], label: string, length: number) => {
    const sums = palette.map(() => 0);
    clues.forEach((clue, i) => {
      let need = 0;
      clue.forEach((run, j) => {
        if (run.color > palette.length) {
          throw new Error(`Invalid color-nonogram: ${label} ${i + 1} uses color ${run.color}, but the palette has ${palette.length}`);
        }
        need += run.count + (j > 0 && clue[j - 1].color === run.color ? 1 : 0);
        sums[run.color - 1] += run.count;
      });
      if (need > length) {
        throw new Error(`Invalid color-nonogram: ${label} ${i + 1} needs ${need} cells but has ${length}`);
      }
    });
    return sums;
  };
  const inRows = totals(rowClues, "row", colClues.length);
  const inCols = totals(colClues, "column", rowClues.length);
  palette.forEach((name, i) => {
    if (inRows[i] !== inCols[i]) {
      throw new Error(`Invalid color-nonogram: rows have ${inRows[i]} ${name} cells but columns have ${inCols[i]}`);
    }
  });
}

interface IrregularNonogramData {
  width: number;
  height: number;
  cells: number[][];
  rowClues: { row: number; start: number; side: "start" | "end"; clues: number[] }[];
  colClues: { col: number; start: number; side: "start" | "end"; clues: number[] }[];
}

function checkIrregularNonogram(data: IrregularNonogramData): void {
  const { width, height, cells } = data;
  const fail = (msg: string) => { throw new Error(`Invalid irregular nonogram: ${msg}`); };
  if (cells.length !== height || cells.some((row) => row.length !== width)) fail(`cells must be ${height} x ${width}`);
  const isBoard = (r: number, c: number) => r >= 0 && c >= 0 && r < height && c < width && cells[r][c] === 1;
  if (!cells.some((row) => row.includes(1))) fail("the board has no cells");
  const taken = new Set<string>();
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) if (cells[r][c] === 1) taken.add(`${r},${c}`);
  const seen = new Set<string>();
  const entries = [
    ...data.rowClues.map((e) => ({ axis: "row" as const, line: e.row, ...e })),
    ...data.colClues.map((e) => ({ axis: "col" as const, line: e.col, ...e })),
  ];
  for (const e of entries) {
    const at = (i: number): [number, number] => (e.axis === "row" ? [e.line, i] : [i, e.line]);
    const name = `${e.axis} ${e.line + 1} clue at ${e.start + 1}`;
    if (!isBoard(...at(e.start)) || isBoard(...at(e.start - 1))) fail(`${name} doesn't start a piece of the board`);
    const key = `${e.axis}:${e.line}:${e.start}`;
    if (seen.has(key)) fail(`${name}: the piece has two clues`);
    seen.add(key);
    let length = 0;
    while (isBoard(...at(e.start + length))) length++;
    const need = e.clues.reduce((a, b) => a + b, 0) + e.clues.length - 1;
    if (need > length) fail(`${name} doesn't fit its ${length} cells`);
    const k = e.clues.length;
    for (let i = 0; i < k; i++) {
      const [r, c] = at(e.side === "start" ? e.start - 1 - i : e.start + length + i);
      if (taken.has(`${r},${c}`)) fail(`${name} overlaps the board or another clue at R${r + 1}C${c + 1}`);
      taken.add(`${r},${c}`);
    }
  }
}
