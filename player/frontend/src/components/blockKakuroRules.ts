import { KakuroBlock, KakuroCell } from "../types/canon";

/** Block Kakuro (type 62) block rules; the kakuro run rules live in liveValidators/kakuro.ts.
 *  Ported to Android as BlockKakuroRules.kt: change both. */

/** The cells of a block, as `"col,row"` value keys (the board's and the answer's keys). */
export function blockKeys(b: KakuroBlock): string[] {
  const keys: string[] = [];
  for (let r = b.top; r < b.top + b.rows; r++) {
    for (let c = b.left; c < b.left + b.cols; c++) keys.push(`${c},${r}`);
  }
  return keys;
}

/** The smallest and largest totals of `n` different digits 1-9. */
export function sumRange(n: number): [number, number] {
  return [(n * (n + 1)) / 2, (n * (19 - n)) / 2];
}

export interface BlockAnalysis {
  /** Cells `"col,row"` whose digit takes part in a broken block. */
  cellErrors: Set<string>;
  /** Indexes into `blocks` of the blocks already broken. */
  blockErrors: Set<number>;
}

/**
 * Certain violations only, like kakuro's runs: a digit repeated in a block, a full
 * block that adds up wrong, a partly filled block already over its sum.
 */
export function analyzeBlocks(blocks: KakuroBlock[], values: Record<string, number>): BlockAnalysis {
  const cellErrors = new Set<string>();
  const blockErrors = new Set<number>();
  blocks.forEach((b, i) => {
    const keys = blockKeys(b);
    const filled = keys.filter((k) => values[k] != null);
    const byDigit = new Map<number, string[]>();
    for (const k of filled) byDigit.set(values[k], [...(byDigit.get(values[k]) ?? []), k]);
    for (const ks of byDigit.values()) {
      if (ks.length > 1) {
        ks.forEach((k) => cellErrors.add(k));
        blockErrors.add(i);
      }
    }
    const total = filled.reduce((a, k) => a + values[k], 0);
    if ((filled.length === keys.length && total !== b.sum) || total > b.sum) {
      filled.forEach((k) => cellErrors.add(k));
      blockErrors.add(i);
    }
  });
  return { cellErrors, blockErrors };
}

/** Every block full, adding up to its sum, with no digit repeated. */
export function blocksSolved(blocks: KakuroBlock[], values: Record<string, number>): boolean {
  return blocks.every((b) => {
    const digits = blockKeys(b).map((k) => values[k]);
    if (digits.some((d) => d == null)) return false;
    return new Set(digits).size === digits.length && digits.reduce((a, d) => a + d, 0) === b.sum;
  });
}

export interface BlockProblem {
  text: string;
  /** The block the problem is about, to mark on the board. */
  block: number;
}

/**
 * Format problems that block saving; the API's checkBlockKakuro (api/src/lib/schema.ts)
 * rejects the same. `sum` may be null mid-edit (a block drawn but not yet numbered).
 */
export function blockKakuroFormatProblems(
  cells: KakuroCell[][],
  blocks: (Omit<KakuroBlock, "sum"> & { sum: number | null })[]
): BlockProblem[] {
  const problems: BlockProblem[] = [];
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const corners = new Map<string, number>();
  blocks.forEach((b, i) => {
    const name = `Block at R${b.top + 1}C${b.left + 1}`;
    const n = b.rows * b.cols;
    if (b.top < 0 || b.left < 0 || b.top + b.rows > rows || b.left + b.cols > cols) {
      problems.push({ text: `${name} runs off the grid`, block: i });
      return;
    }
    if (n > 9) problems.push({ text: `${name} has ${n} cells (at most 9)`, block: i });
    const clues: string[] = [];
    for (let r = b.top; r < b.top + b.rows; r++) {
      for (let c = b.left; c < b.left + b.cols; c++) {
        if (cells[r][c].type !== "empty") clues.push(`R${r + 1}C${c + 1}`);
      }
    }
    if (clues.length) problems.push({ text: `${name} covers clue cell ${clues.join(", ")}`, block: i });
    if (b.sum == null) {
      problems.push({ text: `${name} has no sum`, block: i });
    } else if (n <= 9) {
      const [min, max] = sumRange(n);
      if (b.sum < min || b.sum > max) {
        problems.push({ text: `${name}: ${n} different digits can't add up to ${b.sum}`, block: i });
      }
    }
    const corner = `${b.top + b.rows - 1},${b.left + b.cols - 1}`;
    const other = corners.get(corner);
    if (other != null) {
      problems.push({ text: `${name} ends in the same cell as block ${other + 1}`, block: i });
    } else {
      corners.set(corner, i);
    }
  });
  return problems;
}

