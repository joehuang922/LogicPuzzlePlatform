import { SearchBudget, SearchBudgetExceeded, Verdict, classifyAndSolve } from "../../drivers";
import { SolverPlugin } from "../../types";
import { Placement, SkeletonBoard, SkeletonModel } from "./model";

/** Canonical Skeleton Puzzle (`marks` and hints don't matter here). */
export interface SkeletonPuzzleCanon {
  cells: number[][];
  words: { word: string; hint?: string }[];
}

export interface NumberSkeletonCanon {
  cells: number[][];
  numbers: string[];
}

const SMALL = "ぁぃぅぇぉっゃゅょゎゕゖァィゥェォッャュョヮヵヶ";
const LARGE = "あいうえおつやゆよわかけアイウエオツヤユヨワカケ";

/** A word as written on the board: small kana full-size. Mirrors the frontend's boardLetters. */
export function boardLetters(word: string): string[] {
  return [...word].map((ch) => LARGE[SMALL.indexOf(ch)] ?? ch);
}

/** A plugin for one of the two types: how to read its list, and what its answer calls an entry. */
function skeletonPlugin<Canon, Key extends string>(
  puzzleType: number,
  read: (canon: Canon) => SkeletonBoard,
  key: Key,
): SolverPlugin<Canon, unknown, Placement[]> {
  return {
    puzzleType,
    buildModel: (canon) => SkeletonModel.fromBoard(read(canon)),
    classify: (canon, budget) => classifySkeleton(read(canon), budget),
    serializeSolution: (solution) => ({
      placements: solution.map(({ entry, r, c, dir }) => ({ [key]: entry, r, c, dir })),
    }),
  };
}

/** The drivers' search, with the budget also passed on to the probing. */
export function classifySkeleton(
  board: SkeletonBoard,
  budget?: SearchBudget,
): { verdict: Verdict; solution: Placement[] | null } {
  try {
    return classifyAndSolve(SkeletonModel.fromBoard(board, budget), budget);
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/** Skeleton Puzzle (type 35): solution_repr is { placements: [{ word, r, c, dir }] }. */
export const skeletonPuzzlePlugin = skeletonPlugin(
  35,
  (canon: SkeletonPuzzleCanon) => ({ cells: canon.cells, entries: canon.words.map((w) => boardLetters(w.word)) }),
  "word",
);

/** Number Skeleton (type 69): solution_repr is { placements: [{ number, r, c, dir }] }. */
export const numberSkeletonPlugin = skeletonPlugin(
  69,
  (canon: NumberSkeletonCanon) => ({ cells: canon.cells, entries: canon.numbers.map((n) => [...n]) }),
  "number",
);
