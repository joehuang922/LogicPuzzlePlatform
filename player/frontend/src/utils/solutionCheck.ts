import { PuzzleDefinition } from "../types/puzzle";
import { boardLetters, findSlots } from "../components/skeletonPuzzleRules";

/**
 * The "on track" check, the web twin of Android's PuzzleEngine.matchesSolution: true
 * while every mark the player has made agrees with the puzzle's stored solution
 * (auto-solve `solutionRepr`), false as soon as one doesn't. Unmarked cells never
 * count against it, so a partial board can be on track. It reports no *where*, only
 * *whether*: a player who has gone wrong steps back with Undo until it turns true.
 *
 * Null when the type has no check or the puzzle has no stored solution (types without
 * a solver, puzzles the gate couldn't prove unique) or one whose shape doesn't fit the
 * puzzle. Values use each board's own keys (the same as Android's userValues).
 */
export function matchesSolution(puzzle: PuzzleDefinition, values: Record<string, number>): boolean | null {
  const check = CHECKS[puzzle.puzzleType];
  if (!check) return null;
  const solution = parse(puzzle.solutionRepr);
  if (!solution) return null;
  const expected = check(parse(puzzle.canonRepr) ?? {}, solution);
  if (!expected) return null;
  for (const [key, value] of Object.entries(values)) {
    const verdict = expected(key, value);
    if (verdict === false) return false;
  }
  return true;
}

type Json = Record<string, unknown>;
/** Does mark `value` at `key` agree with the solution? null: not a mark the check reads. */
type Expect = (key: string, value: number) => boolean | null;

function parse(repr: unknown): Json | null {
  const obj = typeof repr === "string" ? JSON.parse(repr) : repr;
  return obj && typeof obj === "object" ? (obj as Json) : null;
}

/** `value` as a rows x cols grid of integers, or null. */
function grid(value: unknown, rows: number, cols: number): number[][] | null {
  if (!Array.isArray(value) || value.length !== rows) return null;
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== cols || !row.every(Number.isInteger)) return null;
  }
  return value as number[][];
}

/** "a,b" (after an optional "x:" prefix) -> [a, b]; null for any other key. */
function pair(key: string, prefix = ""): [number, number] | null {
  if (!key.startsWith(prefix)) return null;
  const m = /^(\d+),(\d+)$/.exec(key.slice(prefix.length));
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** A digit entered at "col,row" must be the solution's digit there (notes ignored). */
function digits(sol: number[][], max = 9): Expect {
  return (key, value) => {
    const cr = pair(key);
    if (!cr || value < 1 || value > max) return null;
    return sol[cr[1]]?.[cr[0]] === value;
  };
}

/** A two-state mark: `on` must be 1 in the solution, `off` must be 0. */
function onOff(sol: number[][], prefix: string, on: number, off: number, rowFirst: boolean): Expect {
  return (key, value) => {
    const ab = pair(key, prefix);
    if (!ab || (value !== on && value !== off)) return null;
    const [r, c] = rowFirst ? ab : [ab[1], ab[0]];
    const want = sol[r]?.[c];
    if (want === undefined) return null;
    return want === (value === on ? 1 : 0);
  };
}

/**
 * Skeleton Puzzle and Number Skeleton: { placements } fill every slot; "p:<slot>" -> list
 * index + 1. Compared as written on the board, so either copy of a repeated entry is right.
 */
function placed(canon: Json, solution: Json, list: string[], entry: "word" | "number"): Expect | null {
  if (!Array.isArray(canon.cells) || !Array.isArray(solution.placements)) return null;
  const at = new Map((solution.placements as Json[]).map((p) => [`${p.r},${p.c},${p.dir}`, list[p[entry] as number]]));
  const want = findSlots(canon.cells as number[][]).map((s) => at.get(`${s.r},${s.c},${s.dir}`));
  if (want.includes(undefined)) return null;
  return (key, value) => {
    const m = /^p:(\d+)$/.exec(key);
    const text = list[value - 1];
    return m && text !== undefined && want[Number(m[1])] !== undefined ? text === want[Number(m[1])] : null;
  };
}

/**
 * Number Link, Balance Link and the L-Rings: { edges: { h, v } }; "h:row,col" / "v:row,col" -> 1 a
 * segment. A cleared segment (0) says nothing.
 */
function segments(canon: Json, s: Json): Expect | null {
  const cells = canon.cells as unknown[][] | undefined;
  const edges = s.edges as Json | undefined;
  if (!Array.isArray(cells) || !Array.isArray(cells[0]) || !edges) return null;
  const h = grid(edges.h, cells.length, cells[0].length - 1);
  const v = grid(edges.v, cells.length - 1, cells[0].length);
  if (!h || !v) return null;
  return (key, value) => {
    if (value !== 1) return null;
    const sol = key.startsWith("h:") ? h : key.startsWith("v:") ? v : null;
    const rc = sol && pair(key, key.slice(0, 2));
    const want = rc ? sol[rc[0]]?.[rc[1]] : undefined;
    return want === undefined ? null : want === 1;
  };
}

/**
 * Country Road, Yajilix and Majority Yajilix: the loop's segments as above, and "m:row,col" -> 1 a cell
 * marked off the loop, 2 one marked on it.
 */
function segmentsAndMarks(canon: Json, s: Json): Expect | null {
  const drawn = segments(canon, s);
  if (!drawn) return null;
  const { h, v } = s.edges as { h: number[][]; v: number[][] };
  const used = (canon.cells as unknown[][]).map((row, r) =>
    row.map((_, c) => (h[r][c - 1] || h[r][c] || v[r - 1]?.[c] || v[r]?.[c] ? 1 : 0)),
  );
  const marks = onOff(used, "m:", 2, 1, true);
  return (key, value) => (key.startsWith("m:") ? marks(key, value) : drawn(key, value));
}

/** Marks on several grids: "<prefix>row,col" -> 1 must be 1 in that prefix's grid, 2 must be 0. */
function layered(layers: Record<string, number[][] | null>): Expect | null {
  const checks: Expect[] = [];
  for (const [prefix, sol] of Object.entries(layers)) {
    if (!sol) return null;
    checks.push(onOff(sol, prefix, 1, 2, true));
  }
  return (key, value) => {
    for (const check of checks) {
      const verdict = check(key, value);
      if (verdict !== null) return verdict;
    }
    return null;
  };
}

const CHECKS: Record<number, (canon: Json, solution: Json) => Expect | null> = {
  // Sudoku: { hints: N x N }, N = room_width * room_height (default 3x3).
  1: (canon, s) => {
    const n = ((canon.room_width as number | undefined) ?? 3) * ((canon.room_height as number | undefined) ?? 3);
    const sol = grid(s.hints, n, n);
    return sol && digits(sol, n);
  },
  // Unequal sudoku: { hints: N x N }, N the canon hints' side (9, or a 6x6 mini, ...).
  29: (canon, s) => {
    const n = (Array.isArray(canon.hints) && (canon.hints as unknown[]).length) || 9;
    const sol = grid(s.hints, n, n);
    return sol && digits(sol, n);
  },
  // Calc sudoku: { hints: N x N }, N the canon hints' side (9 in print).
  66: (canon, s) => {
    const n = (Array.isArray(canon.hints) && (canon.hints as unknown[]).length) || 9;
    const sol = grid(s.hints, n, n);
    return sol && digits(sol, n);
  },
  // Joint sudoku: { hints: N x N }, N the canon hints' side (7 in print).
  64: (canon, s) => {
    const n = (Array.isArray(canon.hints) && (canon.hints as unknown[]).length) || 7;
    const sol = grid(s.hints, n, n);
    return sol && digits(sol, n);
  },
  // Chain sudoku: { hints: N x N }, N the canon hints' side.
  53: (canon, s) => {
    const n = (Array.isArray(canon.hints) && (canon.hints as unknown[]).length) || 6;
    const sol = grid(s.hints, n, n);
    return sol && digits(sol, n);
  },
  // Diagonal sudoku: { hints: 9x9 }, as sudoku.
  63: (_canon, s) => {
    const sol = grid(s.hints, 9, 9);
    return sol && digits(sol);
  },
  // Diff-1 sudoku: { hints: 9x9 }, as sudoku.
  67: (_canon, s) => {
    const sol = grid(s.hints, 9, 9);
    return sol && digits(sol);
  },
  // Framed sudoku: { hints: 9x9 }, as sudoku.
  65: (_canon, s) => {
    const sol = grid(s.hints, 9, 9);
    return sol && digits(sol);
  },
  // Arrow sudoku: { hints: 9x9 }, as sudoku.
  72: (_canon, s) => {
    const sol = grid(s.hints, 9, 9);
    return sol && digits(sol);
  },
  // Zigzag sudoku: { hints: 9x9 }, as sudoku.
  52: (_canon, s) => {
    const sol = grid(s.hints, 9, 9);
    return sol && digits(sol);
  },
  // Combo sudoku: { subboards: [{ x, y, answers: 9x9 }] }, one per canon board.
  2: (canon, s) => {
    const boards = canon.subboards as { x: number; y: number }[] | undefined;
    const solved = s.subboards as { x: number; y: number; answers: unknown }[] | undefined;
    if (!Array.isArray(boards) || !Array.isArray(solved) || boards.length !== solved.length) return null;
    const byCell = new Map<string, number>();
    for (const [i, sb] of solved.entries()) {
      const answers = grid(sb?.answers, 9, 9);
      if (!answers || sb.x !== boards[i].x || sb.y !== boards[i].y) return null;
      for (let r = 0; r < 9; r++) {
        for (let c = 0; c < 9; c++) byCell.set(`${3 * sb.x + c},${3 * sb.y + r}`, answers[r][c]);
      }
    }
    return (key, value) => (byCell.has(key) && value >= 1 && value <= 9 ? byCell.get(key) === value : null);
  },
  // Nurimaze: { states: rows x cols, 1 black, 2 white }; "col,row" -> 1 black, 2 marked
  // white (the same values).
  3: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    if (!sol) return null;
    return (key, value) => {
      const cr = pair(key);
      if (!cr || (value !== 1 && value !== 2)) return null;
      return sol[cr[1]]?.[cr[0]] === value;
    };
  },
  // Nuritwin: { states: rows x cols of 0/1 }; "col,row" -> 1 shaded, 2 marked unshaded.
  9: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Slitherlink: { edges: { h: (rows+1) x cols, v: rows x (cols+1) } }; "h:row,col" /
  // "v:row,col" -> 1 line, 2 cross.
  5: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    const edges = s.edges as Json | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0]) || !edges) return null;
    const rows = cells.length;
    const cols = cells[0].length;
    const h = grid(edges.h, rows + 1, cols);
    const v = grid(edges.v, rows, cols + 1);
    if (!h || !v) return null;
    const checkH = onOff(h, "h:", 1, 2, true);
    const checkV = onOff(v, "v:", 1, 2, true);
    return (key, value) => (key.startsWith("h:") ? checkH(key, value) : checkV(key, value));
  },
  // Masyu: { edges: { h: rows x (cols-1), v: (rows-1) x cols } } between cell centres;
  // "h:row,col" / "v:row,col" -> 1 line (the board has no crosses).
  7: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    const edges = s.edges as Json | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0]) || !edges) return null;
    const rows = cells.length;
    const cols = cells[0].length;
    const h = grid(edges.h, rows, cols - 1);
    const v = grid(edges.v, rows - 1, cols);
    if (!h || !v) return null;
    const checkH = onOff(h, "h:", 1, 0, true);
    const checkV = onOff(v, "v:", 1, 0, true);
    return (key, value) => (key.startsWith("h:") ? checkH(key, value) : checkV(key, value));
  },
  // Slalom: { trail: { h: rows x (cols-1), v: (rows-1) x cols } } between cell centres;
  // "h:row,col" / "v:row,col" -> 1 line, as Masyu.
  10: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    const trail = s.trail as Json | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0]) || !trail) return null;
    const rows = cells.length;
    const cols = cells[0].length;
    const h = grid(trail.h, rows, cols - 1);
    const v = grid(trail.v, rows - 1, cols);
    if (!h || !v) return null;
    const checkH = onOff(h, "h:", 1, 0, true);
    const checkV = onOff(v, "v:", 1, 0, true);
    return (key, value) => (key.startsWith("h:") ? checkH(key, value) : checkV(key, value));
  },
  // Shakashaka: { states: rows x cols, 0 no triangle, 1-4 the triangle }; "col,row" ->
  // 1-4 a triangle (must match), 5 a dot (must be no triangle).
  11: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    if (!sol) return null;
    return (key, value) => {
      const cr = pair(key);
      const want = cr ? sol[cr[1]]?.[cr[0]] : undefined;
      if (want === undefined) return null;
      if (value >= 1 && value <= 4) return want === value;
      return value === 5 ? want === 0 : null;
    };
  },
  // Tile Paint: { states: rows x cols of 0/1 }; "col,row" -> 1 shaded, 2 marked unshaded.
  40: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Double Choco: { grids: { h: (rows-1) x cols, v: rows x (cols-1) } } room borders;
  // "h:row,col" / "v:row,col" -> 1 a border, which must be one. A cleared border says nothing.
  4: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    const grids = s.grids as Json | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0]) || !grids) return null;
    const h = grid(grids.h, cells.length - 1, cells[0].length);
    const v = grid(grids.v, cells.length, cells[0].length - 1);
    if (!h || !v) return null;
    return (key, value) => {
      if (value !== 1) return null;
      const sol = key.startsWith("h:") ? h : key.startsWith("v:") ? v : null;
      const rc = sol && pair(key, key.slice(0, 2));
      const want = rc ? sol[rc[0]]?.[rc[1]] : undefined;
      return want === undefined ? null : want === 1;
    };
  },
  // Choco Banana: { states: rows x cols of 0/1 }; "c:col,row" -> 1 shaded, 2 marked banana.
  16: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "c:", 1, 2, false);
  },
  // Number Link and Balance Link.
  17: segments,
  32: segments,
  // L-Ring and Perfect L-Ring.
  33: segments,
  42: segments,
  41: segmentsAndMarks,
  46: segmentsAndMarks,
  47: segmentsAndMarks,
  77: segmentsAndMarks, // Dotchi Loop
  79: segmentsAndMarks, // Icebarn
  // Kinkonkan: { mirrors: rows x cols } of 0 none, 1 "/", 2 "\"; "c:row,col" -> the same, or
  // 3 = • (no mirror here).
  78: (canon, s) => {
    const clues = canon.clues as { top: unknown[]; left: unknown[] };
    const sol = grid(s.mirrors, clues.left.length, clues.top.length);
    return (
      sol &&
      ((key, value) => {
        if (value === 0 || !key.startsWith("c:")) return null;
        const [r, c] = key.slice(2).split(",").map(Number);
        return (sol[r]?.[c] ?? 0) === (value === 3 ? 0 : value);
      })
    );
  },
  // Picto Link: { edges: { h, v }, singles: [[row, col]] }; "h:row,col" / "v:row,col"
  // -> 1 a segment, "s:row,col" -> 1 a filled single. A cleared mark (0) says nothing.
  27: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    const edges = s.edges as Json | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0]) || !edges || !Array.isArray(s.singles)) return null;
    const rows = cells.length;
    const cols = cells[0].length;
    const h = grid(edges.h, rows, cols - 1);
    const v = grid(edges.v, rows - 1, cols);
    if (!h || !v) return null;
    const singles = new Set((s.singles as unknown[]).map((rc) => String(rc)));
    return (key, value) => {
      if (value !== 1) return null;
      const rc = pair(key, key.slice(0, 2));
      if (!rc) return null;
      if (key.startsWith("s:")) return singles.has(String(rc));
      const sol = key.startsWith("h:") ? h : key.startsWith("v:") ? v : null;
      const want = sol?.[rc[0]]?.[rc[1]];
      return want === undefined ? null : want === 1;
    };
  },
  // Norinori: { states: rows x cols of 0/1 }; "c:col,row" -> 1 shaded, 2 marked unshaded.
  // Sized from the walls (rows = h.length + 1, cols = v[0].length + 1), as LITS.
  23: (canon, s) => {
    const g = canon.grids as { h?: unknown[]; v?: unknown[][] } | undefined;
    if (!g?.h || !Array.isArray(g.v?.[0])) return null;
    const sol = grid(s.states, g.h.length + 1, g.v[0].length + 1);
    return sol && onOff(sol, "c:", 1, 2, false);
  },
  // Heyawake: { states: height x width of 0/1 }; "col,row" -> 1 shaded, 2 marked unshaded.
  21: (canon, s) => {
    const height = canon.height as number | undefined;
    const width = canon.width as number | undefined;
    if (!Number.isInteger(height) || !Number.isInteger(width)) return null;
    const sol = grid(s.states, height!, width!);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Hitori: { states: rows x cols of 0/1 }; "col,row" -> 1 shaded, 2 marked unshaded.
  26: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Nurikabe: { states: rows x cols, 1 sea, 0 island }; "col,row" -> 1 sea, 2 marked island.
  24: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Akari: { states: rows x cols, 1 bulb, 0 none }; "col,row" -> 1 bulb, 2 marked no-bulb.
  18: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Corner Chain: { states: rows x cols, 1 shaded, 0 white }; "col,row" -> 1 shaded, 2 marked.
  30: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Ripple Effect: { numbers: rows x cols }; "col,row" -> the entered number (any size: a
  // number bigger than its room is simply off track).
  25: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.numbers, cells.length, cells[0].length);
    return sol && digits(sol, cells.length * cells[0].length);
  },
  // Minus Room: Ripple Effect's answer and keys.
  39: (canon, s) => CHECKS[25](canon, s),
  // Half-Full Paint: { states: height x width of 0/1 }; "col,row" -> 1 shaded, 2 marked unshaded.
  48: (canon, s) => {
    const sol = grid(s.states, Number(canon.height), Number(canon.width));
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Nonogram: { cells: rows x cols of 0/1 }; "col,row" -> 1 filled, 2 crossed.
  6: (canon, s) => {
    const rows = (canon.rowClues as unknown[] | undefined)?.length ?? 0;
    const cols = (canon.colClues as unknown[] | undefined)?.length ?? 0;
    const sol = grid(s.cells, rows, cols);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Irregular Nonogram: { cells: height x width of 0/1 }; "col,row" -> 1 filled, 2 crossed
  // (Nonogram's keys and check). Off-board cells are 0 and take no marks.
  45: (canon, s) => {
    const sol = grid(s.cells, (canon.height as number) ?? 0, (canon.width as number) ?? 0);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Color Nonogram: { cells: rows x cols, 0 empty, 1..n color }; "col,row" -> color, -1 crossed.
  71: (canon, s) => {
    const rows = (canon.rowClues as unknown[] | undefined)?.length ?? 0;
    const cols = (canon.colClues as unknown[] | undefined)?.length ?? 0;
    const sol = grid(s.cells, rows, cols);
    return sol && ((key, value) => {
      const cr = pair(key);
      if (!cr || value === 0) return null;
      return sol[cr[1]]?.[cr[0]] === (value === -1 ? 0 : value);
    });
  },
  // Zebra Rope: { states: height x width of 0/1 }; "col,row" -> 1 shaded, 2 marked unshaded.
  36: (canon, s) => {
    const sol = grid(s.states, (canon.height as number) ?? 0, (canon.width as number) ?? 0);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Kakuro: { values: rows x cols, 0 off the white cells }.
  12: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.values, cells.length, cells[0].length);
    return sol && digits(sol);
  },
  // Block Kakuro: kakuro's answer and keys.
  62: (canon, s) => CHECKS[12](canon, s),
  // Yajilin: { blacks: rows x cols, edges: { h: rows x (cols-1), v: (rows-1) x cols } };
  // "b:row,col" -> 1 shaded, 2 marked unshaded; "h:row,col" / "v:row,col" -> 1 line.
  13: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    const edges = s.edges as Json | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0]) || !edges) return null;
    const rows = cells.length;
    const cols = cells[0].length;
    const blacks = grid(s.blacks, rows, cols);
    const h = grid(edges.h, rows, cols - 1);
    const v = grid(edges.v, rows - 1, cols);
    if (!blacks || !h || !v) return null;
    const checks: Record<string, Expect> = {
      b: onOff(blacks, "b:", 1, 2, true),
      h: onOff(h, "h:", 1, 0, true),
      v: onOff(v, "v:", 1, 0, true),
    };
    return (key, value) => checks[key[0]]?.(key, value) ?? null;
  },
  // Kuralin: Yajilin's answer and keys, on a height x width board.
  28: (canon, s) => {
    const { height, width } = canon as { height?: number; width?: number };
    if (!height || !width) return null;
    return CHECKS[13]({ cells: Array.from({ length: height }, () => Array(width).fill(null)) }, s);
  },
  // Skeleton Puzzle: { placements: [{ word, r, c, dir }] }.
  35: (canon, s) => {
    const words = canon.words as { word: string }[] | undefined;
    return Array.isArray(words) ? placed(canon, s, words.map((w) => boardLetters(w.word).join("")), "word") : null;
  },
  // Number Skeleton: { placements: [{ number, r, c, dir }] }.
  69: (canon, s) => (Array.isArray(canon.numbers) ? placed(canon, s, canon.numbers as string[], "number") : null),
  // Sinkamino: { states: rows x cols of 0/1 }; "col,row" -> 1 a placed square, 2 marked none.
  31: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const sol = grid(s.states, cells.length, cells[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Omino Tree: { grids: { h, v } } block walls, Double Choco's grids and keys.
  38: (canon, s) => CHECKS[4]({ cells: canon.numbers }, s),
  // Tentai Show: { edges: { h: (rows-1) x cols, v: rows x (cols-1) } } region walls;
  // "h:row,col" / "v:row,col" -> 1 a wall. Double Choco's grids and keys.
  20: (canon, s) => {
    const { height, width } = canon as { height?: number; width?: number };
    if (!height || !width) return null;
    return CHECKS[4]({ cells: Array.from({ length: height }, () => Array(width).fill(0)) }, { grids: s.edges });
  },
  // Hell Golf: { trails: [{ path: [[r, c], ...] }] }, aligned with the balls; "t:ball:step"
  // -> r * cols + c + 1, the ball's step-th stop (its origin, step 0, isn't stored), which
  // must be the solution's. A move past the end of the trail is wrong too.
  19: (canon, s) => {
    const cols = (canon.lakes as unknown[][] | undefined)?.[0]?.length;
    const balls = canon.balls as unknown[] | undefined;
    const trails = s.trails as { path?: unknown }[] | undefined;
    if (!cols || !Array.isArray(balls) || !Array.isArray(trails) || trails.length !== balls.length) return null;
    const stops: number[][] = [];
    for (const t of trails) {
      const path = Array.isArray(t?.path) ? grid(t.path, t.path.length, 2) : null;
      if (!path) return null;
      stops.push(path.map(([r, c]) => r * cols + c + 1));
    }
    return (key, value) => {
      const m = /^t:(\d+):(\d+)$/.exec(key);
      const path = m && stops[Number(m[1])];
      return path && value > 0 ? path[Number(m[2])] === value : null;
    };
  },
  // Fillomino: { numbers: rows x cols, edges }; "c:col,row" -> the entered number, which
  // must match; "h:row,col" / "v:row,col" -> 1 a wall, which must sit where the solution's
  // numbers change (between two rooms).
  14: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const rows = cells.length;
    const cols = cells[0].length;
    const sol = grid(s.numbers, rows, cols);
    if (!sol) return null;
    return (key, value) => {
      const cr = pair(key, "c:");
      if (cr) return value >= 1 ? sol[cr[1]]?.[cr[0]] === value : null;
      const h = pair(key, "h:");
      if (h && value === 1 && h[0] + 1 < rows && h[1] < cols) return sol[h[0]][h[1]] !== sol[h[0] + 1][h[1]];
      const v = pair(key, "v:");
      if (v && value === 1 && v[0] < rows && v[1] + 1 < cols) return sol[v[0]][v[1]] !== sol[v[0]][v[1] + 1];
      return null;
    };
  },
  // Pencils: { trails: { h, v }, heads, edges: { h, v } }; "th:r,c" / "tv:r,c" -> 1 a
  // trail segment, "hd:r,c" -> a placed head's direction code, "eh:r,c" / "ev:r,c" -> 1 a
  // wall: each must be in the solution there.
  8: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const rows = cells.length;
    const cols = cells[0].length;
    const t = s.trails as Json | undefined;
    const e = s.edges as Json | undefined;
    const layers: Record<string, number[][] | null> = {
      th: grid(t?.h, rows, cols - 1),
      tv: grid(t?.v, rows - 1, cols),
      hd: grid(s.heads, rows, cols),
      eh: grid(e?.h, rows - 1, cols),
      ev: grid(e?.v, rows, cols - 1),
    };
    if (Object.values(layers).some((g) => !g)) return null;
    return (key, value) => {
      const layer = layers[key.slice(0, 2)];
      const rc = layer && key[2] === ":" ? pair(key.slice(3)) : null;
      if (!layer || !rc || value === 0) return null;
      const want = layer[rc[0]]?.[rc[1]];
      return want === undefined ? null : want === value;
    };
  },
  // Shikaku: { rects: [{ r, c, w, h }] }; "rect:r,c" -> w * 1000 + h, a rectangle drawn
  // with its top-left corner there, which must be one of the solution's rectangles.
  22: (_canon, s) => {
    if (!Array.isArray(s.rects)) return null;
    const want = new Map<string, number>();
    for (const q of s.rects as Record<string, unknown>[]) {
      if (![q?.r, q?.c, q?.w, q?.h].every(Number.isInteger)) return null;
      want.set(`${q.r},${q.c}`, (q.w as number) * 1000 + (q.h as number));
    }
    return (key, value) => {
      if (!key.startsWith("rect:") || value <= 0) return null;
      return want.get(key.slice(5)) === value;
    };
  },
  // Tetro Chain K: { states: height x width, 1 = shaded }; "col,row" -> 1 shaded, 2 a dot.
  50: (canon, s) => {
    const sol = grid(s.states, Number(canon.height), Number(canon.width));
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Balloon Box: { lines: { h, v }, walls: { h, v } }; "h:row,col" / "v:row,col" -> 1 a string's
  // segment, "wh:row,col" / "wv:row,col" -> 1 a wall between balloons.
  70: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const [rows, cols] = [cells.length, cells[0].length];
    const lines = s.lines as Json | undefined;
    const walls = s.walls as Json | undefined;
    return layered({
      "h:": grid(lines?.h, rows, cols - 1),
      "v:": grid(lines?.v, rows - 1, cols),
      "wh:": grid(walls?.h, rows - 1, cols),
      "wv:": grid(walls?.v, rows, cols - 1),
    });
  },
  // Mannequin Gate 2: { shaded: rows x cols of 0/1 }; "c:col,row" -> 1 shaded, 2 marked unshaded.
  43: (canon, s) => {
    const sol = grid(s.shaded, Number(canon.rows), Number(canon.cols));
    return sol && onOff(sol, "c:", 1, 2, false);
  },
  // Hashi: { bridges: { h, v } }, 0-2 on each segment; "h:row,col" / "v:row,col" -> 1 or 2
  // bridges. One where the solution has two is on the way there.
  34: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const [rows, cols] = [cells.length, cells[0].length];
    const sol = s.bridges as Json | undefined;
    const h = grid(sol?.h, rows, cols - 1);
    const v = grid(sol?.v, rows - 1, cols);
    if (!h || !v) return null;
    return (key, value) => {
      const rc = pair(key.slice(2));
      const want = rc && (key.startsWith("h:") ? h : key.startsWith("v:") ? v : [])[rc[0]]?.[rc[1]];
      return want === null || want === undefined || value < 1 ? null : value <= want;
    };
  },
  // Whimsical Knight: { segments: [[r1, c1], [r2, c2]][] }, smaller dot first;
  // "s:r1,c1,r2,c2" -> 1 a segment.
  37: (_canon, s) => {
    if (!Array.isArray(s.segments)) return null;
    const drawn = new Set(s.segments.map((ends) => `s:${ends}`));
    return (key, value) => (key.startsWith("s:") && value === 1 ? drawn.has(key) : null);
  },
  // Melon Pie: { edges: { h, v } }; "h:row,col" / "v:row,col" -> 1 a segment, 2 a cross.
  49: (canon, s) => {
    const [rows, cols] = [Number(canon.height), Number(canon.width)];
    const sol = s.edges as Json | undefined;
    return layered({ "h:": grid(sol?.h, rows + 1, cols), "v:": grid(sol?.v, rows, cols + 1) });
  },
  // Chain Block: { states: rows x cols, 1 = shaded }; "col,row" -> 1 shaded, 2 a dot.
  51: (canon, s) => {
    const board = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(board) || !Array.isArray(board[0])) return null;
    const sol = grid(s.states, board.length, board[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Kurodoko: { states: rows x cols, 1 = shaded }; "col,row" -> 1 shaded, 2 a dot.
  73: (canon, s) => {
    const board = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(board) || !Array.isArray(board[0])) return null;
    const sol = grid(s.states, board.length, board[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Yajisan-Kazusan: { states: rows x cols, 1 = shaded }; "col,row" -> 1 shaded, 2 a dot.
  75: (canon, s) => {
    const board = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(board) || !Array.isArray(board[0])) return null;
    const sol = grid(s.states, board.length, board[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Middle Loop: Country Road's answer and keys, on a height x width board.
  76: (canon, s) => {
    const { width, height } = canon as { width?: number; height?: number };
    if (!width || !height) return null;
    return segmentsAndMarks({ cells: Array.from({ length: height }, () => Array(width).fill(0)) }, s);
  },
  // Sukoro: { numbers: rows x cols, 0 = empty }; "col,row" -> 1-4 a number, 5 a circle (some
  // number goes here), 6 a cross (stays empty).
  74: (canon, s) => {
    const board = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(board) || !Array.isArray(board[0])) return null;
    const sol = grid(s.numbers, board.length, board[0].length);
    if (!sol) return null;
    const number = digits(sol, 4);
    return (key, value) => {
      if (value !== 5 && value !== 6) return number(key, value);
      const cr = pair(key);
      const want = cr ? sol[cr[1]]?.[cr[0]] : undefined;
      return want === undefined ? null : want > 0 === (value === 5);
    };
  },
  // Nikuzuke: { grids: { h, v } }; "h:row,col" / "v:row,col" -> 1 a border.
  54: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const [rows, cols] = [cells.length, cells[0].length];
    const sol = s.grids as Json | undefined;
    return layered({ "h:": grid(sol?.h, rows - 1, cols), "v:": grid(sol?.v, rows, cols - 1) });
  },
  // Heyamaru: { states: height x width, 1 a circle, 2 a double one }; "col,row" -> 1 or 2 a
  // circle, 3 a dot.
  55: (canon, s) => {
    const sol = grid(s.states, Number(canon.height), Number(canon.width));
    return (
      sol &&
      ((key, value) => {
        const cr = pair(key);
        const want = cr ? sol[cr[1]]?.[cr[0]] : undefined;
        return want === undefined || value < 1 || value > 3 ? null : want === value % 3;
      })
    );
  },
  // Three-way Road: Tetro Chain K's answer and keys.
  56: (canon, s) => CHECKS[50](canon, s),
  // Dumbbell: { dumbbells: [r1, c1, r2, c2][] }; "d:r1,c1,r2,c2" -> 1 a dumbbell, "x:r,c" -> 1 a
  // cell without one.
  57: (_canon, s) => {
    if (!Array.isArray(s.dumbbells)) return null;
    const placed = s.dumbbells as number[][];
    return (key, value) => {
      if (value !== 1) return null;
      if (key.startsWith("d:")) return placed.some((d) => key === `d:${d}`);
      const rc = pair(key, "x:");
      return rc && !placed.some(([r1, c1, r2, c2]) => r1 <= rc[0] && rc[0] <= r2 && c1 <= rc[1] && rc[1] <= c2);
    };
  },
  // Ore Dango: { states: rows x cols, 1 = black }; "col,row" -> 1 black, 2 a dot.
  58: (canon, s) => {
    const board = canon.circles as unknown[][] | undefined;
    if (!Array.isArray(board) || !Array.isArray(board[0])) return null;
    const sol = grid(s.states, board.length, board[0].length);
    return sol && onOff(sol, "", 1, 2, false);
  },
  // Dot Plate: { grids: { h, v } }; "h:row,col" / "v:row,col" -> 1 a line, 2 a cross.
  59: (canon, s) => {
    const dots = canon.dots as unknown[][] | undefined;
    if (!Array.isArray(dots) || !Array.isArray(dots[0])) return null;
    const [rows, cols] = [dots.length - 1, dots[0].length - 1];
    const sol = s.grids as Json | undefined;
    return layered({ "h:": grid(sol?.h, rows - 1, cols), "v:": grid(sol?.v, rows, cols - 1) });
  },
  // Staring Arrows 2: { arrows: rows x cols, 1-4 or 0 }; "row,col" -> 1-4 an arrow, 5 a dot.
  60: (canon, s) => {
    const cells = canon.cells as unknown[][] | undefined;
    if (!Array.isArray(cells) || !Array.isArray(cells[0])) return null;
    const [rows, cols] = [cells.length, cells[0].length];
    const sol = grid(s.arrows, rows, cols);
    return (
      sol &&
      ((key, value) => {
        const rc = pair(key);
        const want = rc ? sol[rc[0]]?.[rc[1]] : undefined;
        return want === undefined || value < 1 || value > 5 ? null : want === value % 5;
      })
    );
  },
  // Fake Arrow: { edges: { h, v }, fakes: rows x cols }; segments as above, "m:row,col" -> 1 a
  // painted arrow or a plain cell off the loop, 2 a true arrow or a plain cell on it.
  61: (canon, s) => {
    const drawn = segments(canon, s);
    const cells = canon.cells as number[][];
    const fakes = drawn && grid(s.fakes, cells.length, cells[0].length);
    if (!fakes) return null;
    const { h, v } = s.edges as { h: number[][]; v: number[][] };
    const off = cells.map((row, r) =>
      row.map((arrow, c) => (arrow ? fakes[r][c] : h[r][c - 1] || h[r][c] || v[r - 1]?.[c] || v[r]?.[c] ? 0 : 1)),
    );
    const marks = onOff(off, "m:", 1, 2, true);
    return (key, value) => (key.startsWith("m:") ? marks(key, value) : drawn(key, value));
  },
  // Double L-Ring: L-Ring's answer and keys.
  68: segments,
  // Picturesque Maze: Number Link's answer and keys, on a canon that gives its size.
  44: (canon, s) => {
    const { height, width } = canon as { height?: number; width?: number };
    if (!height || !width) return null;
    return segments({ cells: Array.from({ length: height }, () => new Array(width).fill(0)) }, s);
  },
  // LITS: { shaded: rows x cols of 0/1 }; "c:col,row" -> 1 shaded, 2 marked unshaded.
  15: (canon, s) => {
    const g = canon.grids as { h?: unknown[]; v?: unknown[][] } | undefined;
    if (!g?.h || !Array.isArray(g.v?.[0])) return null;
    const sol = grid(s.shaded, g.h.length + 1, g.v[0].length + 1);
    return sol && onOff(sol, "c:", 1, 2, false);
  },
};

/** The types with an on-track check; every type with a solver must be one (see the test). */
export const checkedPuzzleTypes = (): number[] => Object.keys(CHECKS).map(Number);
