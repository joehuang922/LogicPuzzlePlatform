# Diff-1 Sudoku

**Puzzle Type ID:** 67

Japanese name: 一差ナンプレ (ナンプレランド's "Land Special" pages).

## Question structure description

A standard 9x9 sudoku grid with 3x3 boxes outlined by thick lines; digits run 1-9. Some
cells hold a given digit. On some of the edges between two orthogonally adjacent cells
sits a **double line** (二重線): a short white bar outlined in ink, centred on the shared
edge and about 80% of a cell long. The two cells on either side of a double line hold
digits that differ by exactly 1. Two neighbours **without** a double line differ by 2 or
more: every consecutive pair on the board is marked.

This is [joint sudoku](../joint-sudoku/joint-sudoku.md)'s rule on a plain sudoku board
(with boxes, drawn as an ordinary ruled grid rather than separate squares). Double lines
sit on thin cell edges and on thick box edges alike.

The board is always the standard 9x9 with 3x3 boxes: the canon has no shape fields.

It stays a type of its own rather than a boxed joint sudoku because the magazine
publishes the two as different puzzles (一差ナンプレ, ジョイントナンプレ), with different
print layouts. They may be merged later if new variants blur the line.

### Canonical JSON structure

Sample board 1 (Question 236):

```json
{
  "hints": [
    [2,0,0,0,0,5,8,0,0],
    [0,0,4,1,0,0,2,0,0],
    [0,0,3,0,0,6,0,7,0],
    [5,0,0,0,1,0,4,0,0],
    [0,0,0,9,0,4,0,0,0],
    [0,0,1,0,2,0,0,0,7],
    [0,7,0,5,0,0,3,0,0],
    [0,0,8,0,0,9,1,0,0],
    [0,0,5,8,0,0,0,0,9]
  ],
  "right": [
    [0,0,0,0,0,0,0,0],
    [0,1,0,0,0,1,0,0],
    [0,0,1,0,0,1,0,0],
    [0,0,0,0,0,0,0,0],
    [0,1,0,0,1,0,0,1],
    [0,0,0,1,0,1,0,0],
    [0,0,0,1,0,0,0,0],
    [0,0,1,0,0,0,1,0],
    [0,0,0,0,0,0,0,0]
  ],
  "down": [
    [0,0,0,0,1,0,0,0,0],
    [1,0,1,1,1,0,0,0,0],
    [0,1,0,0,0,1,1,1,1],
    [0,0,0,0,0,0,0,0,1],
    [1,0,0,0,0,0,0,0,0],
    [0,1,1,0,0,0,0,1,1],
    [0,0,0,0,1,0,0,0,0],
    [0,1,0,1,0,0,0,0,0]
  ]
}
```

- `hints`: 9x9 (`hints[row][col]`). `0` = empty, `1-9` = given digit.
- `right`: 9 rows x 8 (`right[row][col]`): `1` = a double line between cell `(row, col)`
  and its right neighbour `(row, col+1)`, `0` = none.
- `down`: 8 rows x 9 (`down[row][col]`): `1` = a double line between cell `(row, col)`
  and the cell below it `(row+1, col)`, `0` = none.

The same `hints` / `right` / `down` layout and 0/1 values as joint sudoku, fixed at 9x9.
JSON Schema fixes the array sizes; the API (`semanticChecks`) adds nothing beyond it
(givens that break the rule are a misread warning, not a format problem).

Sample boards 2-4 (Questions 237, 238, 239) are
[diff-1-sudoku-board-2.canon.json](diff-1-sudoku-board-2.canon.json),
[diff-1-sudoku-board-3.canon.json](diff-1-sudoku-board-3.canon.json) and
[diff-1-sudoku-board-4.canon.json](diff-1-sudoku-board-4.canon.json).

All four samples have exactly one solution (checked by exhaustive search with the rules
below), which confirms both the transcription and the "no line, not consecutive" rule.

### Sample images

- [diff-1-sudoku-board-1.jpg](diff-1-sudoku-board-1.jpg) — Question 236 (photo; the
  next question's header shows below, the rules box's edge at the right)
- [diff-1-sudoku-board-2.jpg](diff-1-sudoku-board-2.jpg) — Question 237 (photo; the
  rules text above, a banner below)
- [diff-1-sudoku-board-3.jpg](diff-1-sudoku-board-3.jpg) — Question 238 (photo; the
  bottom three rows of Question 236 at the top, a neighbouring board cut off at the
  right, a finger over the top-left corner of the upper board)
- [diff-1-sudoku-board-4.jpg](diff-1-sudoku-board-4.jpg) — Question 239 (photo; a
  neighbouring board cut off at the left, the next question's header below)
- [diff-1-sudoku-rules.jpg](diff-1-sudoku-rules.jpg) — the rules box: 二重線を挟んで1つ違い
  の数字が、そのほかの線を挟んで2以上違う数字が入ります ("digits differing by 1 go across a
  double line; digits differing by 2 or more across every other line").

## Answer structure description

The fully filled grid: givens plus the player's digits.

### Canonical JSON structure

```json
{
  "hints": [
    [2,9,6,4,7,5,8,3,1],
    [7,5,4,1,8,3,2,9,6],
    [8,1,3,2,9,6,5,7,4],
    [5,2,9,6,1,7,4,8,3],
    [3,8,7,9,5,4,6,1,2],
    [4,6,1,3,2,8,9,5,7],
    [9,7,2,5,4,1,3,6,8],
    [6,4,8,7,3,9,1,2,5],
    [1,3,5,8,6,2,7,4,9]
  ]
}
```

- `hints`: 9x9 with every cell 1-9 (same shape as sudoku's answer).

## Rules

- Fill every empty cell with a digit from 1 to 9.
- Each row, each column and each 3x3 box contains every digit 1-9 exactly once.
- Two cells on either side of a double line hold consecutive digits (they differ by 1).
- Two neighbouring cells with no double line between them differ by 2 or more.

### Success finishing criteria

All 81 cells are filled AND no row, column or box repeats a digit AND every pair across
a double line differs by exactly 1 AND no other neighbouring pair differs by 1.

## Puzzle Player

### Interactions

Same as sudoku (`SudokuBoard`, as diagonal and framed sudoku):

- Click an empty cell to select it (given cells are not selectable).
- Desktop: a radial menu around the selected cell with 1-9 and erase (X).
- Keyboard: 1-9 to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-9 and clear.
- Hovering a cell highlights its row, column and box.
- Pencil-mark notes as sudoku (note mode toggle, `n` key).
- Errors: On (live validation) marks in red: repeated digits in a row, column or box; a
  double line whose two filled cells are not consecutive (both cells red, the line's
  outline red too); two filled neighbours without a double line that are consecutive
  (both cells red, and a thin red dash on their shared edge shows where a line is
  missing).
- Hint button, as sudoku: highlights the next cell whose digit can be worked out (never
  the digit). Asks the player to fix conflicts first.

### Appearance

The plain sudoku board (white cells, grid lines, thick ink box lines, givens bold black,
player digits grey) with a `joints` overlay in `SudokuBoard` (`DoubleLineLayer.tsx`):
each double line is a white rounded bar outlined in ink, centred on its edge, 80% of a
cell long and ~0.18 of a cell wide, drawn above the grid lines (so it interrupts them, as
in print). Colours are the shared theme literals (white paper, `#222` ink), so board
themes recolor it. Android draws the same bar (`drawDoubleLines`, `ui/board/DoubleLines.kt`)
through `SudokuBoard`'s `lines` parameter.

`DiffOneSudokuBoard.tsx` passes the canon's `right` / `down` to `SudokuBoard`; the rules
live in `diffOneSudokuRules.ts`, which runs joint sudoku's pair check
(`jointSudokuConflicts`) over the boxed 9x9 geometry.

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`, as sudoku: only cells with
hint = 0 count; a cell counts once it holds any digit 1-9.

### Android

- `DiffOneSudokuEngine` (type 67) reuses `SudokuEngine`'s answer, progress and restore
  (same `hints` / notes keys, standard 9x9) and adds the joint checks (joint sudoku's
  adjacent / apart pairs).
- `DiffOneSudokuBoard` draws the double lines on the plain `SudokuBoard` (as diagonal
  and framed sudoku add their overlays), with `liveValidate` as web.
- Digit bar, pencil notes and Hint as sudoku (`DiffOneSudokuHinter` on `UnitHinter`
  with the sudoku geometry plus adjacent / apart relations, parity with the TS solver).
- Admin: authoring type `DIFF_ONE_SUDOKU`; a parsed photo becomes a draft reviewed in
  `DiffOneSudokuEditor` on the player board: tap a cell and use the digit bar to set or
  clear a given; a tap within a quarter cell of an interior edge toggles that edge's
  double line. Fixed 9x9, so no add/remove row or column. No format problems;
  overridable warnings: "No givens", givens that repeat in a row/column/box, givens
  across a double line that aren't consecutive, neighbouring givens without a line that
  are. Batch tile: `DiffOneSudokuMiniBoard`.

## Solver

`player/solver/src/plugins/diff-one-sudoku/` (type 67): gate, stored solution and hints,
on the sudoku-family ladder over the standard 9x9 boxed geometry with joint sudoku's pair
relations (`adjacent` across each double line, `apart` on every other neighbouring pair,
via `withJointGrids` in `plugins/joint-sudoku/board.ts`) and its joint rung.
`solution_repr` is `{ hints }`, driving the on-track check on web and Android. All four
samples prove unique and play from empty to solved by hints alone. Android's
`DiffOneSudokuHinter` replays the TS sequence on all four (`DiffOneSudokuHinterTest`,
fixture `diff_one_sudoku_hints.txt`).

## Puzzle Editor

### Interactions

- The player's board (plain sudoku grid with double lines), fixed 9x9.
- Click a cell to select it, then type 1-9 to set a given, or Backspace/0 to clear.
- Click near an interior edge (within a quarter cell of it) to toggle its double line.
- Givens that repeat, or that break the rule (across a line but not consecutive, or
  neighbours without a line that are consecutive) are marked red (a likely misread;
  overridable).
- No format problems: every edit keeps a valid 9x9 canon.
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON
  textarea to fix it (as the other editors do).

## Puzzle Parser

`parsers/src/puzzle_parsers/diff_one_sudoku/` (`DiffOneSudokuParser`, type 67).

- Solid grid lines: `rectify_board` (flattened as every parser) then
  `find_grid_lines`, as diagonal sudoku. The double lines interrupt grid lines but
  leave most of each, so the lattice fits on all four samples.
- Photos show other boards: neighbours cut off at the page edges, the bottom rows of
  the previous board above (board 3), the next question's header. `rectify_board`
  picks the complete bordered board.
- Givens: `read_grid_clues` with `allow_multi_digits=False`, max 9; type id in
  `_OCR_TYPES`.
- Double lines (`read_double_lines`): geometric, no OCR or Gemini. For each interior
  edge, a strip across the middle 40% of the edge, reaching 0.12 of a cell either side
  of the line, is averaged along the edge into a profile across it. A double line
  shows as ink - white core - ink (two dark runs around a core at least 0.03 of a cell
  wide; the samples measure 0.057-0.076); a plain edge is one dark run, thin or thick.
  A digit's stroke starts beyond 0.15 of a cell from the line, outside the strip, so it
  never forms the far side of a core (a wider strip read digit edges as lines).
- Validates: 9x9 hints 0-9, `right` 9x8 and `down` 8x9 of 0/1.
- All four samples pinned in `parsers/tests/test_diff_one_sudoku_parser.py` against
  `diff-1-sudoku-board-{1,2,3,4}.canon.json`: givens (EasyOCR) at full and Android
  size (2000 px long side), double lines also at 1080 and 800 px wide, plus a synthetic
  board with lines on thin and thick edges beside heavy digits. Debug images:
  `05_cells.png` (givens), `06_double_lines.png` (lines read, in red).

# Misc

## Naming

Type name `diff-1-sudoku` (schema `schemas/canon/diff-1-sudoku.json`, parser
`puzzle_type`); code identifiers use `DiffOneSudoku` / `diffOneSudoku` /
`diff_one_sudoku`, since an identifier can't start with or contain `-1`.

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. This applies to `userValues`,
`initialUserValues` and `onValuesChange`.
