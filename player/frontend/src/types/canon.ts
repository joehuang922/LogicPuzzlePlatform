export interface SudokuCanon {
  // Room size, default 3x3. The board is N x N, N = room_width * room_height (<= 30).
  room_width?: number;
  room_height?: number;
  // N x N, 0 = empty, 1..N = given
  hints: number[][];
}

export interface SudokuAnswer {
  // N x N committed answers (canon hints merged with the player's entries)
  hints: number[][];
  // N x N; each cell an ascending list of candidate digits (1..N). Optional/additive:
  // absent on legacy snapshots. A cell with a committed answer carries [].
  notes?: number[][][];
}

export interface ComboSudokuSubBoard {
  x: number;
  y: number;
  hints: number[][];
}

export interface ComboSudokuCanon {
  room_width?: number;
  room_height?: number;
  subboards: ComboSudokuSubBoard[];
}

export interface NurimazeCanon {
  cells: number[][];
  grids: {
    h: number[][];
    v: number[][];
  };
}

export interface DoubleChocoCanon {
  cells: [number, number][][];
}

export interface DoubleChocoAnswer {
  grids: {
    h: number[][];
    v: number[][];
  };
}

export interface SlitherlinkCanon {
  cells: number[][];
}

export interface SlitherlinkAnswer {
  edges: {
    h: number[][];
    v: number[][];
  };
}

export interface NonogramCanon {
  rowClues: number[][];
  colClues: number[][];
}

export interface NonogramAnswer {
  cells: number[][];
}

export interface MasyuCanon {
  cells: number[][];
}

export interface MasyuAnswer {
  edges: {
    h: number[][];
    v: number[][];
  };
}

export interface PencilsCanon {
  cells: number[][];
}

export interface PencilsAnswer {
  trails: {
    h: number[][];
    v: number[][];
  };
  heads: number[][];
  edges: {
    h: number[][];
    v: number[][];
  };
}

export interface NuritwinCanon {
  cells: number[][];
  grids: {
    h: number[][];
    v: number[][];
  };
}

export interface NuritwinAnswer {
  states: number[][];
}

export interface SlalomGate {
  orientation: "h" | "v";
  line: number;
  from: number;
  to: number;
  number: number | null;
}

export interface SlalomCanon {
  cells: number[][];
  start: { row: number; col: number };
  gateCount: number;
  gates: SlalomGate[];
}

export interface SlalomAnswer {
  trail: {
    h: number[][];
    v: number[][];
  };
}

export interface ShakashakaCanon {
  cells: number[][];
}

export interface ShakashakaAnswer {
  states: number[][];
}

export type KakuroCell =
  | { type: "clue"; right?: number | null; down?: number | null }
  | { type: "empty" };

export interface KakuroCanon {
  cells: KakuroCell[][];
}

export interface KakuroAnswer {
  values: number[][];
}

// Block Kakuro (type 62): a kakuro grid plus blocks, rectangles of empty cells whose
// digits are all different and add up to `sum` (printed in the bottom-right cell).
// Blocks may overlap. Answers and player values are kakuro's.
export interface KakuroBlock {
  top: number; // row of the top-left cell
  left: number; // col of the top-left cell
  rows: number;
  cols: number;
  sum: number;
}

export interface BlockKakuroCanon extends KakuroCanon {
  blocks: KakuroBlock[];
}

export type BlockKakuroAnswer = KakuroAnswer;

export type YajilinClue = {
  dir: "up" | "down" | "left" | "right";
  num: number;
};

export interface YajilinCanon {
  cells: (YajilinClue | null)[][];
}

export interface YajilinAnswer {
  blacks: number[][];
  edges: {
    h: number[][];
    v: number[][];
  };
}

export interface FillominoCanon {
  cells: number[][];
}

export interface FillominoAnswer {
  numbers: number[][];
  edges: {
    h: number[][];
    v: number[][];
  };
}

export interface LitsCanon {
  grids: {
    h: number[][];
    v: number[][];
  };
}

export interface LitsAnswer {
  shaded: number[][];
}

export interface ChocoBananaCanon {
  cells: number[][];
}

export interface ChocoBananaAnswer {
  // rows x cols tri-state: 0 = unknown, 1 = shaded (chocolate), 2 = white-mark (banana)
  states: number[][];
}

export interface NumberLinkCanon {
  // rows x cols: 0 = empty, positive integer = numbered endpoint (each value appears twice)
  cells: number[][];
}

export interface NumberLinkAnswer {
  edges: {
    // h: rows x (cols-1) — segment between (r,c) and (r,c+1); 1 = drawn, 0 = none
    h: number[][];
    // v: (rows-1) x cols — segment between (r,c) and (r+1,c); 1 = drawn, 0 = none
    v: number[][];
  };
}

export interface AkariCanon {
  // rows x cols: -1 = white/empty, 0-4 = black wall with number, 5 = black wall no number
  cells: number[][];
}

export interface AkariAnswer {
  // rows x cols (only white cells): 0 = empty, 1 = bulb, 2 = dot/no-bulb mark
  states: number[][];
}

export interface HellGolfBall {
  r: number;
  c: number;
  n: number;
}

export interface HellGolfCanon {
  // height x width: 1 = lake cell (may not be stopped on), 0 = normal cell
  lakes: number[][];
  // balls with position (r, c) and starting number n; count equals goals.length
  balls: HellGolfBall[];
  // goal positions [r, c] (H marks); count equals balls.length
  goals: number[][];
}

export interface HellGolfAnswer {
  // aligned by index with canon.balls; each trail is an ordered list of stop cells
  // starting at the ball origin and ending on a goal
  trails: { path: number[][] }[];
}

export interface TentaishowDot {
  // doubled coordinates: cell (r, c) center is (2r+1, 2c+1).
  // parity of (dr, dc): odd/odd = cell center, odd/even = vertical edge,
  // even/odd = horizontal edge, even/even = grid corner.
  dr: number;
  dc: number;
  // 0 = open/white circle, 1 = filled/black circle (cosmetic only)
  color: number;
}

export interface TentaishowCanon {
  width: number;
  height: number;
  dots: TentaishowDot[];
}

export interface TentaishowAnswer {
  edges: {
    // h: (height-1) x width — wall between row r and row r+1 at col c; 1 = wall, 0 = none
    h: number[][];
    // v: height x (width-1) — wall between col c and col c+1 at row r; 1 = wall, 0 = none
    v: number[][];
  };
}

export interface HeyawakeRoom {
  // zero-based top-left cell of the rectangular room
  r: number;
  c: number;
  // room size in cells
  w: number;
  h: number;
  // number of black cells required in this room; null/undefined = unclued
  clue?: number | null;
}

export interface HeyawakeCanon {
  width: number;
  height: number;
  rooms: HeyawakeRoom[];
}

export interface HeyawakeAnswer {
  // height x width; 0 = unset, 1 = black, 2 = white-marked
  states: number[][];
}

// Heyamaru: Heyawake's rooms; a clue is the room's circle total (○ 1, ◎ 2).
export type HeyamaruCanon = HeyawakeCanon;

export interface HeyamaruAnswer {
  // height x width; 0 = unset, 1 = ○, 2 = ◎, 3 = dot (no circle)
  states: number[][];
}

export interface ShikakuCanon {
  // rows x cols; 0 = empty (no clue), positive integer = area clue
  cells: number[][];
}

export interface ShikakuRect {
  r: number; // top row (0-based)
  c: number; // left column (0-based)
  w: number; // width in columns (>= 1)
  h: number; // height in rows (>= 1)
}

export interface ShikakuAnswer {
  rects: ShikakuRect[];
}

export interface NorinoriCanon {
  grids: {
    h: number[][];
    v: number[][];
  };
}

export interface NorinoriAnswer {
  // rows x cols tri-state: 0 = empty, 1 = shaded, 2 = marked (a solver-aid dot that
  // stays unshaded). Both shaded and marked cells are substantial player input, so the
  // full grid round-trips. `shaded` is the legacy shape, still read on restore.
  states?: number[][];
  /** @deprecated legacy answers before marks were persisted; still accepted on restore. */
  shaded?: number[][];
}

export interface NurikabeCanon {
  // rows x cols; 0 = empty, positive integer = island clue (island size)
  cells: number[][];
}

export interface NurikabeAnswer {
  // rows x cols; 0 = unset, 1 = black (sea), 2 = white-marked (solver aid)
  states: number[][];
}

export interface HitoriCanon {
  // rows x cols; every cell holds a positive integer (no empty cells)
  cells: number[][];
}

export interface HitoriAnswer {
  // rows x cols; 0 = unset, 1 = shaded, 2 = marked (circled; stays unshaded)
  states: number[][];
}

export interface RippleEffectCanon {
  // rows x cols; 0 = empty, positive integer = pre-filled clue
  cells: number[][];
  // thick room borders; board perimeter is implicit
  edges: {
    h: number[][]; // (rows-1) x cols: h[r][c] = border between cell[r][c] and cell[r+1][c]
    v: number[][]; // rows x (cols-1): v[r][c] = border between cell[r][c] and cell[r][c+1]
  };
}

export interface RippleEffectAnswer {
  // rows x cols; every cell filled with a positive integer
  numbers: number[][];
}

export interface PictoLinkCanon {
  // rows x cols: 0 = empty, positive integer = clue whose value is the path length.
  // values >= 2 come in matched pairs; 1 is a standalone single cell. No upper limit.
  cells: number[][];
}

export interface PictoLinkAnswer {
  edges: {
    // h: rows x (cols-1) — segment between (r,c) and (r,c+1); 1 = drawn, 0 = none
    h: number[][];
    // v: (rows-1) x cols — segment between (r,c) and (r+1,c); 1 = drawn, 0 = none
    v: number[][];
  };
  // standalone filled cells (only ever 1-clue cells); each [row, col]
  singles: [number, number][];
}

export interface KuralinCircle {
  // doubled coordinates: cell (r, c) center is (2r+1, 2c+1). Circles sit on grid lines:
  // odd/even = vertical edge (2 cells), even/odd = horizontal edge (2 cells),
  // even/even = corner (4 cells). Never odd/odd.
  dr: number;
  dc: number;
  // 0 = white (more white cells), 1 = black (more black cells), 2 = gray (equal)
  color: number;
}

export interface KuralinCanon {
  width: number;
  height: number;
  circles: KuralinCircle[];
}

export interface KuralinAnswer {
  // height x width; 1 = blackened, 0 = not
  blacks: number[][];
  edges: {
    // h: height x (width-1) — loop segment between (r,c) and (r,c+1); 1 = drawn, 0 = none
    h: number[][];
    // v: (height-1) x width — loop segment between (r,c) and (r+1,c); 1 = drawn, 0 = none
    v: number[][];
  };
}

// Unequal sudoku (type 29): an N x N board (4..9). Sign codes: 0 = none, 1 = this cell
// smaller (< / ∧), 2 = this cell larger (> / ∨).
export interface UnequalSudokuCanon {
  // Boxes are room_width x room_height (default 3x3, the 9x9) with N their product;
  // `boxes: false` drops them (rows and columns only) and N is the side of `hints`.
  room_width?: number;
  room_height?: number;
  boxes?: boolean;
  // N x N, 0 = empty, 1-N = given
  hints: number[][];
  // N x (N-1): sign between (row, col) and (row, col + 1)
  right: number[][];
  // (N-1) x N: sign between (row, col) and (row + 1, col)
  down: number[][];
}

export interface UnequalSudokuAnswer {
  // N x N committed answers (givens merged with the player's entries)
  hints: number[][];
  // N x N pencil-mark candidates, as in SudokuAnswer
  notes?: number[][][];
}

// Calc sudoku (type 66): unequal sudoku's board and sign grids, plus a number grid of the
// same shape per direction: 0 = none, > 0 = sum of the two cells, < 0 = their difference
// in either order (stored as printed, e.g. -3). A gap holds a sign or a number, not both.
export interface CalcSudokuCanon extends UnequalSudokuCanon {
  // N x (N-1): number between (row, col) and (row, col + 1)
  right_num?: number[][];
  // (N-1) x N: number between (row, col) and (row + 1, col)
  down_num?: number[][];
}

export type CalcSudokuAnswer = UnequalSudokuAnswer;

// Zigzag sudoku (type 52): a 9x9 sudoku whose boxes are nine irregular 9-cell rooms.
export interface ZigzagSudokuCanon {
  // 9x9, 0 = empty, 1-9 = given
  hints: number[][];
  edges: {
    // 8x9: h[r][c] = 1 is a wall between (r, c) and (r + 1, c)
    h: number[][];
    // 9x8: v[r][c] = 1 is a wall between (r, c) and (r, c + 1)
    v: number[][];
  };
}

// Chain sudoku (type 53): an N x N boxless sudoku (4..9) whose chains of linked cells
// take the place of boxes. Link styles: 0 = none, 1 = black, 2 = grey, 3 = white.
export interface ChainSudokuCanon {
  // N x N, 0 = empty, 1-N = given
  hints: number[][];
  links: {
    // N x (N-1): link between (row, col) and (row, col + 1)
    h: number[][];
    // (N-1) x N: link between (row, col) and (row + 1, col)
    v: number[][];
    // (N-1) x (N-1): link between (row, col) and (row + 1, col + 1)
    dr: number[][];
    // (N-1) x (N-1): link between (row, col + 1) and (row + 1, col)
    dl: number[][];
  };
}

export interface ChainSudokuAnswer {
  // N x N committed answers (givens merged with the player's entries)
  hints: number[][];
  // N x N pencil-mark candidates, as in SudokuAnswer
  notes?: number[][][];
}

// Framed sudoku (type 65): a standard 9x9 sudoku with sum cages (frames) outlined by
// dashed lines. Digits may repeat in a cage (no killer-sudoku rule); only its sum binds.
export interface FramedSudokuCanon {
  // 9x9, 0 = empty, 1-9 = given
  hints: number[][];
  // 9x9, 0 = none, otherwise the cage sum on the cage's first cell (reading order)
  sums: number[][];
  edges: {
    // 8x9: h[r][c] = 1 is a cage wall between (r, c) and (r + 1, c)
    h: number[][];
    // 9x8: v[r][c] = 1 is a cage wall between (r, c) and (r, c + 1)
    v: number[][];
  };
}

export interface FramedSudokuAnswer {
  // 9x9 committed answers (givens merged with the player's entries)
  hints: number[][];
  // 9x9 pencil-mark candidates, as in SudokuAnswer
  notes?: number[][][];
}

// Arrow sudoku (type 72): a standard 9x9 sudoku with arrows. An arrow's circle holds the
// sum of its other cells; digits may repeat along it where the sudoku rules allow.
export interface ArrowSudokuCanon {
  // 9x9, 0 = empty, 1-9 = given
  hints: number[][];
  // arrows, each an ordered list of [row, col] cells from the circle to the arrowhead;
  // steps go to any of the 8 neighbours
  arrows: number[][][];
}

export interface ArrowSudokuAnswer {
  // 9x9 committed answers (givens merged with the player's entries)
  hints: number[][];
  // 9x9 pencil-mark candidates, as in SudokuAnswer
  notes?: number[][][];
}

export interface ZigzagSudokuAnswer {
  // 9x9 committed answers (givens merged with the player's entries)
  hints: number[][];
  // 9x9 pencil-mark candidates, as in SudokuAnswer
  notes?: number[][][];
}

export interface CornerChainCanon {
  // rows x cols; 0 = empty, positive integer = size of the island containing the cell
  cells: number[][];
}

export interface CornerChainAnswer {
  // rows x cols; 0 = unset, 1 = black, 2 = white-marked (solver aid)
  states: number[][];
}

export interface SinkaminoCanon {
  // rows x cols; 0 = white, 1 = black, 2 = given square
  cells: number[][];
  // trails, each an ordered list of [row, col] cells from tail to head
  arrows: number[][][];
}

export interface SinkaminoAnswer {
  // rows x cols; 0 = unset, 1 = placed square, 2 = marked (no square)
  states: number[][];
}

export interface BalanceLinkCanon {
  // rows x cols; 0 = white, 1 = black, 10-71 = symbol (tens = shape, ones = 0 white / 1 black)
  cells: number[][];
}

export interface BalanceLinkAnswer {
  // h: rows x (cols-1), v: (rows-1) x cols; 1 = segment drawn
  edges: { h: number[][]; v: number[][] };
}

export interface LRingCanon {
  // rows x cols; 0 = empty, 1 = arrow up, 2 = right, 3 = down, 4 = left
  cells: number[][];
}

export interface LRingAnswer {
  // h: rows x (cols-1), v: (rows-1) x cols; 1 = loop segment drawn
  edges: { h: number[][]; v: number[][] };
}

/** Perfect L-Ring (type 42): L-Ring's question and answer, with one more rule. */
export type PerfectLRingCanon = LRingCanon;
export type PerfectLRingAnswer = LRingAnswer;

/** Double L-Ring (type 68): L-Ring's question and answer; a crossing cell has all four segments. */
export type DoubleLRingCanon = LRingCanon;
export type DoubleLRingAnswer = LRingAnswer;

export interface MannequinGate2Canon {
  rows: number;
  cols: number;
  // Each line lists every cell it passes through, in order, as [row, col]; consecutive
  // cells are 8-neighbours.
  lines: number[][][];
}

export interface MannequinGate2Answer {
  // rows x cols; 1 = shaded
  shaded: number[][];
}

export interface HashiCanon {
  // rows x cols lattice points; 0 = no island, 1-8 = an island with that number
  cells: number[][];
}

export interface HashiAnswer {
  // h: rows x (cols-1), v: (rows-1) x cols; bridges (0, 1 or 2) on each unit segment
  bridges: { h: number[][]; v: number[][] };
}

export interface SkeletonPuzzleWord {
  // the kana as printed, small kana included
  word: string;
  // the parenthesised text, shown but never placed
  hint?: string;
}

export interface SkeletonPuzzleMark {
  r: number;
  c: number;
  label: string;
}

export interface SkeletonPuzzleCanon {
  // rows x cols; 1 = a cell, 0 = not a cell
  cells: number[][];
  words: SkeletonPuzzleWord[];
  // double-framed cells for a prize question, display only
  marks?: SkeletonPuzzleMark[];
}

export interface SkeletonPuzzlePlacement {
  // index into the canon's words
  word: number;
  // the slot's first cell
  r: number;
  c: number;
  dir: "across" | "down";
}

export interface SkeletonPuzzleAnswer {
  placements: SkeletonPuzzlePlacement[];
}

// Number Skeleton / Nansuke (type 69). A grid of white cells and black blocks; every
// number fills one slot (maximal across/down run of 2+ white cells), one digit per cell.
export interface NumberSkeletonCanon {
  // rows x cols; 1 = a white cell, 0 = a black block
  cells: number[][];
  // the number list in print order, as digit strings (leading zeros kept)
  numbers: string[];
}

export interface NumberSkeletonPlacement {
  // index into the canon's numbers
  number: number;
  // the slot's first cell
  r: number;
  c: number;
  dir: "across" | "down";
}

export interface NumberSkeletonAnswer {
  placements: NumberSkeletonPlacement[];
}

// Zebra Rope (type 36). Circles share Kuralin's doubled coordinates and colour codes.
export type ZebraRopeCircle = KuralinCircle;

export interface ZebraRopeCanon {
  width: number;
  height: number;
  // each rope: ordered [row, col] cells; consecutive cells are 8-neighbours
  ropes: [number, number][][];
  circles: ZebraRopeCircle[];
}

export interface ZebraRopeAnswer {
  // height x width; 0 = unset, 1 = shaded, 2 = marked unshaded (solver aid)
  states: number[][];
}

// Whimsical Knight (type 37). Points use doubled lattice coordinates: dot (r, c) is
// (2r, 2c); a midpoint between orthogonal neighbours has exactly one odd coordinate.
export interface WhimsicalKnightPoint {
  dr: number;
  dc: number;
}

export interface WhimsicalKnightCanon {
  // dot counts
  rows: number;
  cols: number;
  // (rows - 1) x (cols - 1); 1 = gray square in the cell between dots
  gray: number[][];
  // on a dot or an orthogonal midpoint: the loop goes straight through
  circles: WhimsicalKnightPoint[];
  // on a dot: the loop turns at a right angle
  squares: WhimsicalKnightPoint[];
}

export interface WhimsicalKnightAnswer {
  // each segment is [[r1, c1], [r2, c2]], the smaller dot first, sorted
  segments: [number, number][][];
}

// Omino Tree (type 38). Cells are (r, c), row 0 at the top.
export type OminoTreeDir = "up" | "down" | "left" | "right";

export interface OminoTreeArrow {
  // start cell; the end cell is its neighbour in `dir`
  r: number;
  c: number;
  dir: OminoTreeDir;
}

export interface OminoTreeCanon {
  rows: number;
  cols: number;
  // rows x cols; 0 = no number, n > 0 = the size of the cell's block
  numbers: number[][];
  arrows: OminoTreeArrow[];
}

export interface OminoTreeAnswer {
  grids: {
    // (rows - 1) x cols; 1 = wall between (r, c) and (r + 1, c)
    h: number[][];
    // rows x (cols - 1); 1 = wall between (r, c) and (r, c + 1)
    v: number[][];
  };
}

// Minus Room (type 39). Cells are (r, c), row 0 at the top; circles use doubled
// coordinates: cell (r, c) is (2r, 2c), an edge has exactly one odd coordinate.
export interface MinusRoomCircle {
  dr: number;
  dc: number;
  // the difference of its two cells
  value: number;
}

export interface MinusRoomCanon {
  rows: number;
  cols: number;
  // cells take 1..max
  max: number;
  // rows x cols; 0 = empty, 1..max = given
  cells: number[][];
  // room walls: h (rows - 1) x cols, v rows x (cols - 1); 1 = wall
  edges: { h: number[][]; v: number[][] };
  circles: MinusRoomCircle[];
}

export interface MinusRoomAnswer {
  // rows x cols, givens included; 0 = empty
  numbers: number[][];
}

// Tile Paint (type 40). cells[r][c] is null for a tile cell or a Kakuro-style clue cell
// counting the shaded cells of its run to the right / below (null = no number).
export interface TilePaintClue {
  right: number | null;
  down: number | null;
}

export interface TilePaintCanon {
  cells: (TilePaintClue | null)[][];
  grids: {
    // (rows - 1) x cols; 1 = wall between (r, c) and (r + 1, c)
    h: number[][];
    // rows x (cols - 1); 1 = wall between (r, c) and (r, c + 1)
    v: number[][];
  };
}

export interface TilePaintAnswer {
  // rows x cols; 0 = unset, 1 = shaded, 2 = marked; clue cells 0
  states: number[][];
}

// Country Road (type 41). Rooms are cells joined across edges without a wall.
export interface CountryRoadCanon {
  // rows x cols; 0 = no number, N >= 1 = the room's number, printed in this cell
  cells: number[][];
  grids: {
    // (rows - 1) x cols; 1 = wall between (r, c) and (r + 1, c)
    h: number[][];
    // rows x (cols - 1); 1 = wall between (r, c) and (r, c + 1)
    v: number[][];
  };
}

export interface CountryRoadAnswer {
  edges: {
    // rows x (cols - 1); 1 = loop segment between (r, c) and (r, c + 1)
    h: number[][];
    // (rows - 1) x cols; 1 = loop segment between (r, c) and (r + 1, c)
    v: number[][];
  };
  // rows x cols; 0 none, 1 = × (unused), 2 = • (used); solving aids only
  marks: number[][];
}

// Picturesque Maze (type 44). Walls lie on cell edges; the outer border is a wall
// except at the entrance and exit openings.
export type MazeSide = "top" | "bottom" | "left" | "right";

export interface MazeOpening {
  side: MazeSide;
  // column for top/bottom, row for left/right
  index: number;
}

export interface PicturesqueMazeCanon {
  width: number;
  height: number;
  walls: {
    // (height - 1) x width; 1 = wall between (r, c) and (r + 1, c)
    h: number[][];
    // height x (width - 1); 1 = wall between (r, c) and (r, c + 1)
    v: number[][];
  };
  entrance: MazeOpening;
  exit: MazeOpening;
}

export interface PicturesqueMazeAnswer {
  edges: {
    // height x (width - 1); 1 = path segment between (r, c) and (r, c + 1)
    h: number[][];
    // (height - 1) x width; 1 = path segment between (r, c) and (r + 1, c)
    v: number[][];
  };
}

// Irregular Nonogram (type 45). Board cells are a mask over a bounding box; each segment
// (maximal run of board cells along a row or column) has at most one clue, printed at one
// end of it ("start" = left / above, "end" = right / below).
export interface IrregularNonogramClue {
  // A column for a row segment, a row for a column segment: the segment's first cell.
  start: number;
  side: "start" | "end";
  // Run lengths in reading order (left to right, top to bottom)
  clues: number[];
}

export interface IrregularNonogramCanon {
  width: number;
  height: number;
  // height x width; 1 = board cell
  cells: number[][];
  rowClues: (IrregularNonogramClue & { row: number })[];
  colClues: (IrregularNonogramClue & { col: number })[];
}

export interface IrregularNonogramAnswer {
  // height x width; 0 = unset, 1 = filled, 2 = crossed
  cells: number[][];
}

// Yajilix (type 46). A clue counts the non-clue cells from it to the board's edge in
// `dir` that the loop turns in (L), goes straight through (I) or skips (X).
export type YajilixKind = "L" | "I" | "X";
export type YajilixDir = "up" | "down" | "left" | "right";

export interface YajilixClue {
  kind: YajilixKind;
  num: number;
  dir: YajilixDir;
}

export interface YajilixCanon {
  // rows x cols; null = empty cell
  cells: (YajilixClue | null)[][];
}

export interface YajilixAnswer {
  edges: {
    // rows x (cols - 1); 1 = loop segment between (r, c) and (r, c + 1)
    h: number[][];
    // (rows - 1) x cols; 1 = loop segment between (r, c) and (r + 1, c)
    v: number[][];
  };
  // rows x cols; 0 none, 1 = × (unused), 2 = • (used); solving aids only
  marks: number[][];
}

// Majority Yajilix (type 47). Yajilix's clue without a number: the letter is the class
// with strictly the most non-clue cells from the clue to the edge in `dir`.
export interface MajorityYajilixClue {
  kind: YajilixKind;
  dir: YajilixDir;
}

export interface MajorityYajilixCanon {
  // rows x cols; null = empty cell
  cells: (MajorityYajilixClue | null)[][];
}

export type MajorityYajilixAnswer = YajilixAnswer;

// Half-Full Paint (type 48). Rooms by thick walls; circles on grid lines (Kuralin's doubled
// coordinates and colours) show the majority of the cells they touch.
export interface HalfFullPaintCircle {
  dr: number;
  dc: number;
  color: 0 | 1 | 2; // 0 = white, 1 = black, 2 = gray
}

export interface HalfFullPaintCanon {
  width: number;
  height: number;
  grids: {
    // (height - 1) x width; 1 = wall between (r, c) and (r + 1, c)
    h: number[][];
    // height x (width - 1); 1 = wall between (r, c) and (r, c + 1)
    v: number[][];
  };
  circles: HalfFullPaintCircle[];
}

export interface HalfFullPaintAnswer {
  // height x width; 0 unset, 1 shaded, 2 dot (marked unshaded)
  states: number[][];
}

// Melon Pie (type 49). Circles on grid points (r 0..height, c 0..width); lines run along
// the grid lines joining same-coloured circles in pairs, crossing straight at points.
export interface MelonPieCircle {
  r: number;
  c: number;
  color: 0 | 1 | 2; // 0 = white, 1 = black, 2 = gray
}

export interface MelonPieCanon {
  width: number;
  height: number;
  circles: MelonPieCircle[];
}

export interface MelonPieAnswer {
  edges: {
    // (height + 1) x width; 1 = segment (r, c)-(r, c+1), 2 = × mark
    h: number[][];
    // height x (width + 1); 1 = segment (r, c)-(r+1, c), 2 = × mark
    v: number[][];
  };
}

// Tetro Chain K (type 50). Kuralin's canon: circles on grid lines show the majority of
// the cells they touch; the shaded cells are tetrominoes chained through corners.
export interface TetroChainKCanon {
  width: number;
  height: number;
  circles: HalfFullPaintCircle[];
}

export interface TetroChainKAnswer {
  // height x width; 0 unset, 1 shaded, 2 dot (marked unshaded)
  states: number[][];
}

// Three-way Road (type 56). Tetro Chain K's circles plus ▽ cells; the white cells form a
// connected road where a ▽ has 3 white neighbours and every other white cell 2.
export interface ThreeWayRoadCanon {
  width: number;
  height: number;
  // [row, col] cells holding a ▽ (always white)
  triangles: [number, number][];
  circles: HalfFullPaintCircle[];
}

export interface ThreeWayRoadAnswer {
  // height x width; 0 unset, 1 shaded, 2 dot (marked white)
  states: number[][];
}

// Dumbbell (type 57). Country Road's board: rooms by thick walls, a room may hold one
// number (its dumbbell's length in cells). The player places dumbbells.
export type DumbbellCanon = CountryRoadCanon;

export interface DumbbellAnswer {
  // [r1, c1, r2, c2]: a dumbbell's two end cells, (r1, c1) first in row-major order
  dumbbells: [number, number, number, number][];
  // rows x cols; 0 none, 1 = × (solving aid)
  marks: number[][];
}

// Chain Block (type 51). Black clue cells hold a number (the size of their block) or a
// question mark (-1, size unknown); the player shades blocks chained through corners.
export interface ChainBlockCanon {
  // rows x cols; 0 = empty, n > 0 = clue n, -1 = '?' clue. Clue cells are shaded.
  cells: number[][];
}

export interface ChainBlockAnswer {
  // rows x cols; 0 unset, 1 shaded, 2 dot (marked unshaded); clue cells are 1
  states: number[][];
}

// Kurodoko (type 73). Circled numbers count the unshaded cells they see in the four
// directions, their own cell included; the player shades cells.
export interface KurodokoCanon {
  // rows x cols; 0 = empty, n > 0 = clue n. Clue cells are never shaded.
  cells: number[][];
}

export interface KurodokoAnswer {
  // rows x cols; 0 unset, 1 shaded, 2 dot (marked unshaded); clue cells are 0
  states: number[][];
}

// Sukoro (type 74). The player writes numbers 1-4 in some cells; every number counts its
// orthogonal neighbours that hold a number.
export interface SukoroCanon {
  // rows x cols; 0 = no given, 1-4 = a given
  cells: number[][];
}

export interface SukoroAnswer {
  // rows x cols; 0 = no number, 1-4; givens included
  numbers: number[][];
  // rows x cols; 0 none, 1 circle (a number goes here), 2 cross (stays empty)
  marks?: number[][];
}

// Nikuzuke (type 54). Number clues and gray skeletons (cell-centre paths, 8-way steps);
// the player draws borders into blocks, each one clue = its size, a skeleton's cells in one
// block, crossing skeletons in different blocks.
export interface NikuzukeCanon {
  // height x width; 0 = no clue, n > 0 = clue n
  cells: number[][];
  // each a path of [row, col] cells, consecutive cells 8-neighbours
  skeletons: [number, number][][];
}

export interface NikuzukeAnswer {
  grids: {
    // (height-1) x width: 1 = border between (r,c) and (r+1,c)
    h: number[][];
    // height x (width-1): 1 = border between (r,c) and (r,c+1)
    v: number[][];
  };
}

// Ore Dango (type 58). Circles on a square lattice, some numbered, joined by straight
// lines (across, down or 45°, skipping empty points) into skewers; the player paints
// circles black.
export interface OreDangoCanon {
  // rows x cols; 1 = a circle, 0 = an empty lattice point
  circles: number[][];
  // rows x cols; a circle's number (0 or more), -1 = none
  clues: number[][];
  // each [r1, c1, r2, c2], first end first in reading order
  links: number[][];
}

export interface OreDangoAnswer {
  // rows x cols; 0 = unset (white), 1 = black, 2 = dot (marked white); empty points 0
  states: number[][];
}

export interface DotPlateCanon {
  // (rows+1) x (cols+1) grid points; 1 = a black dot on that point
  dots: number[][];
  // given lines: h (rows-1) x cols below cell (r, c), v rows x (cols-1) right of it
  grids: {
    h: number[][];
    v: number[][];
  };
}

export interface DotPlateAnswer {
  // every interior edge: 0 = empty, 1 = line (given lines included), 2 = cross
  grids: {
    h: number[][];
    v: number[][];
  };
}

export interface StaringArrows2Canon {
  // rows x cols: -1 = white, 0-4 = black cell with that number, 5 = black cell
  cells: number[][];
}

export interface StaringArrows2Answer {
  // rows x cols: 1 = up, 2 = right, 3 = down, 4 = left, 5 = dot, 0 = empty (black cells 0)
  arrows: number[][];
}

// Fake Arrow (type 61). Rooms by thick walls (as Country Road); some cells hold a white
// arrow. The player draws a directed loop and paints each room's one wrong arrow black.
export interface FakeArrowCanon {
  // rows x cols; 0 = no arrow, 1 = up, 2 = right, 3 = down, 4 = left
  cells: number[][];
  grids: {
    // (rows - 1) x cols; 1 = wall between (r, c) and (r + 1, c)
    h: number[][];
    // rows x (cols - 1); 1 = wall between (r, c) and (r, c + 1)
    v: number[][];
  };
}

export interface FakeArrowAnswer {
  edges: {
    // rows x (cols - 1); 1 = loop segment between (r, c) and (r, c + 1)
    h: number[][];
    // (rows - 1) x cols; 1 = loop segment between (r, c) and (r + 1, c)
    v: number[][];
  };
  // rows x cols; 1 = arrow painted black (declared fake); 0 on cells without an arrow
  fakes: number[][];
  // rows x cols; 0 none, 1 = × (plain cell, unused), 2 = • (true arrow / used cell); aids only
  marks: number[][];
}

// Diagonal sudoku (type 63): a 9x9 sudoku whose two main diagonals, (i, i) and
// (i, 8 - i), also hold 1-9 once each. The diagonals come with the type, not the canon.
export interface DiagonalSudokuCanon {
  hints: number[][];
}

// The 9x9 grid, givens included (sudoku's answer shape), plus the pencil marks per
// cell as ascending digit lists.
export interface DiagonalSudokuAnswer {
  hints: number[][];
  notes?: number[][][];
}

// Joint sudoku (type 64): an N x N boxless sudoku (4..9, N the side of `hints`) with
// joints between neighbours: joined cells hold consecutive digits, unjoined ones don't.
export interface JointSudokuCanon {
  // N x N, 0 = empty, 1-N = given
  hints: number[][];
  // N x (N-1): 1 = joint between (row, col) and (row, col + 1)
  right: number[][];
  // (N-1) x N: 1 = joint between (row, col) and (row + 1, col)
  down: number[][];
}

export interface JointSudokuAnswer {
  // N x N committed answers (givens merged with the player's entries)
  hints: number[][];
  // N x N pencil-mark candidates, as in SudokuAnswer
  notes?: number[][][];
}

// Diff-1 sudoku (type 67, 一差ナンプレ): a standard 9x9 sudoku with 3x3 boxes and double
// lines on edges between neighbours: cells across a double line differ by exactly 1,
// every other neighbouring pair by 2 or more (joint sudoku's rule with boxes).
export interface DiffOneSudokuCanon {
  // 9 x 9, 0 = empty, 1-9 = given
  hints: number[][];
  // 9 x 8: 1 = double line between (row, col) and (row, col + 1)
  right: number[][];
  // 8 x 9: 1 = double line between (row, col) and (row + 1, col)
  down: number[][];
}

export interface DiffOneSudokuAnswer {
  // 9 x 9 committed answers (givens merged with the player's entries)
  hints: number[][];
  // 9 x 9 pencil-mark candidates, as in SudokuAnswer
  notes?: number[][][];
}

// Balloon box (type 70, 風船箱): grey cells split into rectangular balloons, and strings
// through cell centres from each number to one cell of a balloon of that many cells.
export interface BalloonBoxCanon {
  // rows x cols: -1 = grey cell, 0 = white cell, n >= 1 = white cell with the number n
  cells: number[][];
}

export interface BalloonBoxAnswer {
  lines: {
    // rows x (cols-1): 1 = string segment between (row, col) and (row, col + 1)
    h: number[][];
    // (rows-1) x cols: 1 = string segment between (row, col) and (row + 1, col)
    v: number[][];
  };
  walls: {
    // (rows-1) x cols: 1 = balloon wall between (row, col) and (row + 1, col)
    h: number[][];
    // rows x (cols-1): 1 = balloon wall between (row, col) and (row, col + 1)
    v: number[][];
  };
}

// Color Nonogram types (type 71)
/** A run of painted cells: how many, and which palette color (1-based). */
export interface ColorNonogramRun {
  count: number;
  color: number;
}

export interface ColorNonogramCanon {
  /** Color names, see COLOR_INKS in components/colorNonogramRules.ts. */
  palette: string[];
  /** Per line, its runs in reading order; [] for a line with nothing to paint. */
  rowClues: ColorNonogramRun[][];
  colClues: ColorNonogramRun[][];
}

export interface ColorNonogramAnswer {
  /** rows x cols; 0 = unset, 1..n = that palette color, -1 = crossed (known empty). */
  cells: number[][];
}

// Yajisan-Kazusan (type 75). A number counts the shaded cells in its arrow's direction. The
// player shades cells, clue cells too: the clue in a shaded cell is void.
export interface YajisanKazusanClue {
  dir: "up" | "down" | "left" | "right";
  num: number;
}

export interface YajisanKazusanCanon {
  // rows x cols; null = no clue
  cells: (YajisanKazusanClue | null)[][];
}

export interface YajisanKazusanAnswer {
  // rows x cols; 0 unset, 1 shaded, 2 dot (marked unshaded); clue cells included
  states: number[][];
}

// Middle Loop (type 76).
export interface MiddleLoopDot {
  // doubled coordinates: cell (r, c) center is (2r+1, 2c+1). odd/odd = a cell center,
  // odd/even = the line between two columns, even/odd = between two rows. Never even/even.
  dr: number;
  dc: number;
}

export interface MiddleLoopCanon {
  width: number;
  height: number;
  dots: MiddleLoopDot[];
}

export interface MiddleLoopAnswer {
  edges: {
    // h: height x (width-1) — loop segment between (r,c) and (r,c+1); 1 = drawn, 0 = none
    h: number[][];
    // v: (height-1) x width — loop segment between (r,c) and (r+1,c); 1 = drawn, 0 = none
    v: number[][];
  };
  // height x width; the player's own marks: 0 = none, 1 = × (off the loop), 2 = • (on it)
  marks?: number[][];
}

// Dotchi Loop (type 77). Country Road's board with circles in the cells: 0 none, 1 white (on
// the loop), 2 black (off it).
export type DotchiLoopCanon = CountryRoadCanon;

export type DotchiLoopAnswer = CountryRoadAnswer;

// Kinkonkan (type 78). Rooms by thick walls; clues stand outside the border: "" for none,
// otherwise a letter and the number of reflections ("A2"), each letter at two places.
export interface KinkonkanCanon {
  grids: {
    // (height-1) x width: a wall below cell [r][c]
    h: number[][];
    // height x (width-1): a wall right of cell [r][c]
    v: number[][];
  };
  clues: {
    top: string[]; // one per column
    right: string[]; // one per row
    bottom: string[];
    left: string[];
  };
}

export interface KinkonkanAnswer {
  // height x width: 0 = none, 1 = "/", 2 = "\"
  mirrors: number[][];
  // height x width; the player's own marks: 1 = • (no mirror here)
  marks?: number[][];
}

// Icebarn (type 79). Ice cells, arrows across the lines between cells, IN and OUT on the border.
export interface IcebarnOpening {
  side: "top" | "right" | "bottom" | "left";
  index: number; // the column (top, bottom) or the row (left, right)
}

export interface IcebarnCanon {
  // rows x cols; 0 = white, 1 = ice
  cells: number[][];
  arrows: {
    // rows x (cols - 1); between (r, c) and (r, c + 1): 0 none, 1 right, 2 left
    h: number[][];
    // (rows - 1) x cols; between (r, c) and (r + 1, c): 0 none, 1 down, 2 up
    v: number[][];
  };
  in: IcebarnOpening;
  out: IcebarnOpening;
}

export type IcebarnAnswer = CountryRoadAnswer;
