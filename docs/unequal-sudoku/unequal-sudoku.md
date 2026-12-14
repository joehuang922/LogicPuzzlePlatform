# Unequal Sudoku

**Puzzle Type ID:** 29

Japanese name: 不等号ナンプレ.

## Question structure description

An N x N sudoku grid: the standard 9x9 with 3x3 boxes, or a smaller "mini" (6x6 in
variety books such as バラエティナンプレ) that usually has no boxes at all, only rows and
columns. N runs from 4 to 9; digits run 1-N. Some cells hold a given digit. Between
orthogonally adjacent cells sits an inequality sign (`<`, `>`, `∧`, `∨`) saying which
of the two cells holds the smaller digit; the sign's point faces the smaller cell. In
print every adjacent pair carries a sign, but the format allows a pair with none.

In print the cells are separate boxed squares with gaps between them, and the signs sit
in those gaps. The 3x3 boxes are not drawn with thick lines; they show only as faint
shading of the gap background. A boxless mini has no shading.

### Board shape

The shape fields follow plain sudoku's (`room_width` / `room_height`), plus `boxes`.
They are the shared sudoku-family shape (`player/solver/src/plugins/sudoku/dims.ts`,
Android `SudokuEngine.Dims`), so later 6x6 variants reuse them:

- No shape fields: the standard 9x9 with 3x3 boxes. Every canon stored before minis
  existed reads this way unchanged.
- `room_width`, `room_height` (2-4): boxes of that size, and N = their product (6x6
  with `3` x `2` boxes, 4x4 with `2` x `2`).
- `"boxes": false`: no boxes; N is the side of `hints`. Takes no `room_*` fields.

The API (`semanticChecks` in `player/api/src/lib/schema.ts`) rejects a canon whose
grids don't fit one N x N board, whose boxes don't tile it, or whose digits exceed N.

### Canonical JSON structure

Sample board 1 (Question 60):

```json
{
  "hints": [
    [0,0,6,0,0,0,0,3,0],
    [0,0,0,9,0,0,0,0,7],
    [3,0,0,0,0,0,0,0,0],
    [0,3,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,4,0],
    [0,0,0,0,0,0,0,0,6],
    [7,0,0,0,0,6,0,0,0],
    [0,8,0,0,0,0,1,0,0]
  ],
  "right": [
    [1,1,1,1,2,1,2,2],
    [2,1,1,2,2,1,1,1],
    [1,1,2,2,2,1,2,1],
    [2,1,1,2,2,1,2,2],
    [1,1,2,2,1,2,1,2],
    [1,1,2,1,1,2,1,1],
    [1,2,1,2,1,2,1,2],
    [2,2,1,1,2,2,1,1],
    [1,2,2,1,2,2,1,2]
  ],
  "down": [
    [1,2,2,1,2,1,2,1,1],
    [2,1,1,2,1,2,1,2,2],
    [1,2,2,1,1,1,2,1,2],
    [2,2,1,2,2,1,2,1,1],
    [1,1,1,2,2,2,2,2,1],
    [2,1,2,1,2,1,1,1,2],
    [1,2,2,2,1,2,2,2,1],
    [2,1,1,2,2,2,2,1,2]
  ]
}
```

- `hints`: N x N (`hints[row][col]`). `0` = empty, `1-N` = given digit.
- `right`: N rows x N-1 (`right[row][col]`) — the sign between cell `(row, col)` and
  its right neighbour `(row, col+1)`. `0` = no sign, `1` = `<` (left cell smaller),
  `2` = `>` (left cell larger).
- `down`: N-1 rows x N (`down[row][col]`) — the sign between cell `(row, col)` and the
  cell below it `(row+1, col)`. `0` = no sign, `1` = `∧` (upper cell smaller),
  `2` = `∨` (upper cell larger).

In both arrays `1` means "this cell is smaller than the next one" and `2` means "this
cell is larger". This sample has exactly one solution (checked by brute force).

Sample board 3 (Question 73, a boxless 6x6 mini) is
[unequal-sudoku-board-3.canon.json](unequal-sudoku-board-3.canon.json): `"boxes": false`,
`hints` 6x6, `right` 6x5, `down` 5x6. It has one solution, and that solution repeats
digits inside 3x2 blocks, so it is not a boxed 6x6 in disguise.

### Sample images

- [unequal-sudoku-board-1.jpg](unequal-sudoku-board-1.jpg) — Question 60 (photo; parts of
  neighbouring boards and an answer strip show along the edges)
- [unequal-sudoku-board-2.jpg](unequal-sudoku-board-2.jpg) — Question 61 (photo; the
  rules box at the top holds a small 3x9 example grid of the same style)
- [unequal-sudoku-board-3.jpg](unequal-sudoku-board-3.jpg) — Question 73, a 6x6 mini
  without boxes (photo of a curved book page; the next page's board is cut off at the
  right edge)

## Answer structure description

The fully filled grid: givens plus the player's digits.

### Canonical JSON structure

```json
{
  "hints": [
    [4,5,6,7,8,1,9,3,2],
    [8,1,2,9,4,3,5,6,7],
    [3,7,9,6,5,2,8,1,4],
    [9,3,4,8,6,5,7,2,1],
    [1,2,7,4,3,9,6,8,5],
    [5,6,8,1,2,7,3,4,9],
    [2,9,3,5,1,8,4,7,6],
    [7,4,1,3,9,6,2,5,8],
    [6,8,5,2,7,4,1,9,3]
  ]
}
```

- `hints`: N x N with every cell 1-N (same shape as sudoku's answer).

## Rules

- Fill every empty cell with a digit from 1 to N (9 on the standard board, 6 on a 6x6).
- Each row and each column contains every digit 1-N exactly once, and so does each box
  if the board has boxes (3x3 on the 9x9). A boxless mini has no box rule.
- Every inequality sign between two adjacent cells must hold: the cell the sign points
  at holds the smaller digit.

### Success finishing criteria

All N x N cells are filled AND no row, column or box (if any) repeats a digit AND every
sign holds.

## Puzzle Player

### Interactions

Same as sudoku:

- Click an empty cell to select it (given cells are not selectable).
- Desktop: a radial menu around the selected cell with 1-N and erase (X).
- Keyboard: 1-N to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-N and clear.
- Hovering a cell highlights its row, column and box peers (no box on a boxless mini).
- Conflicts are shown in red (with live validation on, as sudoku): duplicate digits in a
  row, column or box, and any sign whose two filled cells break it (the sign turns red
  too).
- Pencil-mark notes work as in sudoku (note mode toggle, `n` key).
- Hint button, as sudoku: highlights the next cell whose digit can be worked out from
  the board and its signs (never the digit). Asks the player to fix conflicts first.

### Appearance

Laid out like the print, so later variants with other clues between neighbouring cells
can reuse the layout:

- Cells are separate white squares with thin dark outlines, with a gap between
  neighbours (about 40% of a cell) that holds the sign, centred in the gap.
- Each box sits on a light rounded backing plate (a boxless mini sits on one light plate), so boxes read as groups, the way
  the print's gap shading does. Box backing plates alternate between two light tints,
  in a checkerboard pattern.
- Givens are bold black, player digits grey (same as sudoku).
- Shared layout: `player/frontend/src/components/gapGrid.tsx` (cell/gap geometry, box
  plates, `InequalitySign`), and the shared board `GapSudokuBoard.tsx` (input, notes,
  Hint), which joint sudoku reuses with its joints in the gaps. Android likewise:
  `GapSudokuBoard.kt`.

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`. Only cells with hint = 0
count; a cell counts once it holds any digit 1-9.

### Android

- `UnequalSudokuEngine` (type 29) reuses `SudokuEngine`'s answer, progress and restore
  (same `hints` / notes keys) and adds the sign checks; `UnequalSudokuBoard` draws the
  print layout on `ZoomableBoard`'s N x N grid, each slot one square plus half a gap on
  every side, so signs sit on slot boundaries and a tap anywhere in a slot is that cell.
  Digit bar and pencil notes as sudoku; Hint as sudoku (`UnequalSudokuHinter`).

## Solver

`player/solver/src/plugins/unequal-sudoku/` (type 29): gate, stored solution and hints.
The sudoku-family ladder runs over the board's sudoku geometry (N x N, boxes or none) with the signs added as
(smaller, larger) cell pairs (`withSigns` in `plugins/sudoku/units.ts`):

- Candidates drop digits that break a sign with a filled neighbour.
- An **inequality** rung (depth 1, after hidden singles) bounds two empty cells across a
  sign: the smaller below the larger's biggest candidate, the larger above the smaller's
  least. Chains of signs push digits off both ends.
- The contradiction rung's propagation (`propagateSingles`) bounds across signs too.

The gate model closes its domains under that same propagation and branches on the
fewest-candidates cell. `solution_repr` is `{ hints }`, as sudoku, which drives the
on-track check on web and Android. Both samples prove unique in milliseconds and play
from empty to solved by hints alone (singles and the inequality rung, no contradiction
step). Android's `UnequalSudokuHinter` replays the TS engine's sequence on both
(`UnequalSudokuHinterTest`).

## Puzzle Editor

### Interactions

- Uses the same print-style layout as the player.
- Size (4x4 to 9x9) and Boxes (none, or each box shape that tiles the board: 3x2 and
  2x3 on a 6x6) selectors. Changing the size keeps the top-left givens and signs and
  resets the boxes (3x3 on a 9x9, none below).
- Click a cell to select it, then type 1-N to set a given, or Backspace/0 to clear.
- Click a gap between two cells to cycle its sign: none → `<` → `>` → none (`∧` / `∨` for
  vertical gaps).
- Givens that repeat a digit or break a sign are marked red (a likely misread).
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON
  textarea to fix it (as the other editors do).

### Android admin

- Authoring type `UNEQUAL_SUDOKU`: a parsed photo becomes an `UnequalSudokuDraft`
  reviewed in `UnequalSudokuEditor` on the player board with every cell editable; a tap
  within a quarter slot of a boundary cycles that gap's sign. The size comes from the
  photo; chips set the boxes (None / each shape that tiles the board). No format
  problems (every edit keeps an N x N board with boxes that tile it); overridable
  warnings: givens that repeat or break a sign, gaps with no sign.

## Puzzle Parser

- First parser with no grid-line detection (`unequal_sudoku/grid_detector.py`): the
  board is an N x N lattice of separate squares (4 <= N <= 9). Find the square cell
  outlines (contours of near-square boxes of the dominant size), link squares one pitch
  apart into a lattice, and keep its complete N x N window, N being the lattice
  component's shorter extent (capped at 9). The window must span the component's full
  height or width, so a 9x9 with a missed square fails instead of reading as an 8x8. Each cell is measured by the
  inner edge of its outline plus the stroke width: a sign whose tip touches an
  outline (board 1, row 2 between columns 6 and 7) merges into the outer contour.
  No warp is needed; every cell and gap is read where it is. Photos also show squares that are not part of the board: neighbouring boards
  cut off at the page edges, the answer strip, the rules-box example grid and the
  1-9 number bar, so the parser must pick the right N x N.
- Boxes: the parser can't read them from print, so a 9x9 is read with 3x3 boxes and a
  smaller board as boxless (the 6x6 minis seen so far print none); the reviewer
  changes it in the editor.
- Givens: crop each square with `cell_ocr.crop_cell` and read with `read_cells`
  (`allow_multi_digits=False`, no zero, max N).
- Signs: each gap between neighbouring squares holds a chevron. Its direction is read
  geometrically, not with OCR or Gemini: a chevron's ink is narrow at the tip and wide
  at the open end, so comparing the ink spread at the two ends of the gap gives the
  direction. An empty gap gives `0`.
- Validates: N x N hints 0-N (4 <= N <= 9), `right` N x N-1 and `down` N-1 x N with
  values 0-2, boxes that tile the board.
- All three samples parse exactly (pinned in `parsers/tests/test_unequal_sudoku_parser.py`
  against `unequal-sudoku-board-{1,2,3}.canon.json`), also at 1080 and 800 px wide and
  at Android size (2000 px on the long side).
  Debug image: `04_cells.png` labels every given and sign.

# Misc

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. This applies to `userValues`,
`initialUserValues` and `onValuesChange`.
