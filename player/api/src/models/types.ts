export enum Difficulty {
  VeryEasy = 1,
  Easy = 2,
  Normal = 3,
  Hard = 4,
  SuperHard = 5,
}

export interface PuzzleType {
  id: number;
  name: string;
  jpLabel: string;
  rule: string;
}

export interface PuzzlePublisher {
  id: number;
  name: string;
  // How many difficulty levels this publisher prints (5 for ★★☆☆☆); null = unknown.
  difficultyScale: number | null;
  collectionCount: number;
}

export interface PuzzleCollection {
  id: number;
  name: string;
  publisherId: number | null;
  // The publisher's name.
  publisher: string | null;
  // The collection's own difficulty scale; null inherits the publisher's.
  difficultyScale: number | null;
  // difficultyScale, else the publisher's: what the parser is told.
  effectiveDifficultyScale: number | null;
  publishAt: string | null;
  coverSrc: string | null;
  // Closed to new puzzles: no create into it, no move into it. Set only by the admin edit.
  sealed: boolean;
}

export interface PuzzleQuestion {
  id: string;
  puzzleType: number;
  title: string | null;
  author: string | null;
  difficulty: number;
  width: number | null;
  height: number | null;
  canonRepr: Record<string, unknown>;
  srcCollection: number | null;
  special: boolean;
  createdAt: string;
  updatedAt: string;
  // Auto-solve gate (docs/auto-solve). Null on unchecked rows or unsupported types.
  solutionRepr: Record<string, unknown> | null;
  validationStatus: "unique" | "multiple" | "none" | "unknown" | null;
}

export interface CreatePuzzleRequest {
  puzzleType: number;
  title?: string;
  author?: string;
  difficulty: number;
  width?: number;
  height?: number;
  canonRepr: Record<string, unknown>;
  srcCollection?: number;
  special?: boolean;
  // Admin override: skip the solver gate and register as "unknown" (flagged for review).
  allowUnverified?: boolean;
}

export interface ListPuzzlesQuery {
  puzzleType?: number;
  limit?: number;
  offset?: number;
}
