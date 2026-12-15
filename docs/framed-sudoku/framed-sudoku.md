# Framed Sudoku

**Puzzle Type ID:** 65

Japanese name: フレーム数独 (printed as フレームナンプレ in ナンプレランド's "Land Special"
pages). It looks like killer sudoku (キラー数独), but without killer's "no repeated digit in
a cage" rule: a frame's only constraint is its sum (see Rules), hence its own name.

Not incubating. Not a picture puzzle.

## Question structure description

A standard 9x9 sudoku (thin cell lines, thick 3x3 box lines) overlaid with **cages**
(フレーム, frames): groups of orthogonally connected cells, each outlined by a dashed line
drawn just inside its cells. Every cell belongs to exactly one cage. A small number in the
top-left corner of a cage's first cell is the cage's **sum**. Unlike classic killer
sudoku, the magazine's boards also have given digits (large, centred), including in cells
that carry a sum.

A cage may cross a thick box line (board 2's 12-cage runs down column 1 from box 4 into
box 7). The sum sits in the cage's first cell in reading order: its topmost row, and the
leftmost cell of that row (board 1's 9-cage `(2,1),(3,0),(3,1)` has its 9 at `(2,1)`).

### Canonical JSON structure

Sample board 1 (Question 179):

```json
{
  "hints": [
    [8,0,0,2,0,0,0,0,0],
    [0,2,0,0,0,5,6,0,0],
    [0,0,0,0,1,0,0,0,0],
    [1,3,0,8,0,0,0,0,9],
    [0,8,4,0,0,0,7,5,0],
    [2,0,0,0,0,4,0,1,3],
    [0,0,0,0,9,0,0,0,0],
    [0,0,8,7,0,0,0,6,0],
    [0,0,0,0,0,8,0,0,5]
  ],
  "sums": [
    [12,0,11,0,13,0,11,4,0],
    [9,3,0,12,0,16,0,16,0],
    [0,9,11,0,0,0,0,21,0],
    [0,0,14,0,12,0,6,0,0],
    [17,0,5,0,12,0,0,11,0],
    [15,12,0,16,10,0,9,0,11],
    [0,0,0,0,13,4,0,10,0],
    [6,0,18,0,0,20,0,0,7],
    [13,0,0,8,0,0,8,0,0]
  ],
  "edges": {
    "h": [
      [1,1,1,1,1,1,0,1,1],
      [0,1,1,1,1,0,1,1,1],
      [1,0,1,1,1,1,1,1,0],
      [1,1,1,1,1,1,1,1,1],
      [1,1,1,1,1,1,1,1,1],
      [0,1,1,0,1,1,1,1,0],
      [1,1,1,1,0,1,1,0,1],
      [1,1,0,1,1,0,1,1,0]
    ],
    "v": [
      [0,1,0,1,0,1,1,0],
      [1,0,1,0,1,1,1,0],
      [1,1,0,0,1,0,1,0],
      [0,1,0,1,0,1,0,1],
      [0,1,0,1,0,0,1,0],
      [1,0,1,1,0,1,0,1],
      [0,1,0,1,1,0,1,1],
      [0,1,0,1,1,0,1,1],
      [0,1,1,0,1,1,0,1]
    ]
  }
}
```

- `hints`: 9x9 (`hints[row][col]`). `0` = empty, `1-9` = given digit.
- `sums`: 9x9. `0` = no sum, otherwise the cage sum printed in that cell (1-405).
- `edges`: the **cage** walls (the dashed outlines), in the zigzag sudoku / minus room
  convention. `edges.h` is 8 rows x 9: `h[r][c] = 1` is a cage wall between `(r, c)` and
  `(r+1, c)`. `edges.v` is 9 rows x 8: `v[r][c] = 1` is a wall between `(r, c)` and
  `(r, c+1)`. The board perimeter is an implicit wall. The 3x3 boxes are implicit (always
  the standard boxes) and are not in `edges`.
- Format rules (hard block, enforced by the API's `semanticChecks` and both editors):
  - the walls split the board into cages, and every wall separates two different cages
    (no dangling wall segment inside a cage);
  - every cage holds exactly one sum, on its first cell in reading order.

  A sum a k-cell cage can't reach (below k or above 9k), or one that disagrees with
  the givens in its cage (givens already over the sum, or a full cage of givens that misses it) is a misread
  warning, not a format problem (overridable).

All seven samples have exactly one solution (CP-SAT) **without** a no-repeat-in-cage
rule (and none of the solutions repeats a digit in a cage anyway), so the magazine's rule
text, which states only the sum, is the whole rule. See Rules.

Boards 2-7 are `framed-sudoku-board-{2..7}.canon.json`, each with a hand-checked parse.

### Sample images

- [framed-sudoku-board-1.jpg](framed-sudoku-board-1.jpg) — Question 179 (photo; the
  prize-entry text above, a banner below).
- [framed-sudoku-board-2.jpg](framed-sudoku-board-2.jpg) — Question 178 (photo; the next
  question's header at the bottom, the facing page's edge on the right).
- [framed-sudoku-board-3.jpg](framed-sudoku-board-3.jpg) — Question 186 (the next
  board's edge on the right, the next question's header below).
- [framed-sudoku-board-4.jpg](framed-sudoku-board-4.jpg) — Question 185 (a neighbouring
  board's edge on the left, a striped banner above).
- [framed-sudoku-board-5.jpg](framed-sudoku-board-5.jpg) — Question 189 (a flat board
  whose bottom-left cage outlines, beside page ink off the board's edge, once pulled the
  shared flattening's line trace off the rulings and bent the warp; see Puzzle Parser).
- [framed-sudoku-board-6.jpg](framed-sudoku-board-6.jpg) — Question 188 (the previous
  board's last rows at the top, a neighbouring board's edge on the right).
- [framed-sudoku-board-7.jpg](framed-sudoku-board-7.jpg) — Question 187 (the previous
  board's last rows at the top, a banner below).
- [framed-sudoku-rules.jpg](framed-sudoku-rules.jpg) — the magazine's title and rules box
  (「点線で囲まれた枠（フレーム）の左上にある小さい数字は、そのフレーム内の数字の合計です」).

## Answer structure description

The fully filled grid: givens plus the player's digits (same shape as sudoku's answer).

### Canonical JSON structure

Board 1's solution:

```json
{
  "hints": [
    [8,4,9,2,7,6,5,3,1],
    [3,2,1,4,8,5,6,9,7],
    [6,5,7,3,1,9,2,8,4],
    [1,3,6,8,5,7,4,2,9],
    [9,8,4,1,3,2,7,5,6],
    [2,7,5,9,6,4,8,1,3],
    [7,6,2,5,9,1,3,4,8],
    [5,1,8,7,4,3,9,6,2],
    [4,9,3,6,2,8,1,7,5]
  ]
}
```

- `hints`: 9x9 with every cell 1-9.

## Rules

- Fill every empty cell with a digit from 1 to 9 so that each row, each column and each
  3x3 box contains every digit exactly once.
- The small number in the top-left of a cage (a frame outlined by dashed lines) is the
  sum of the digits in that cage.
- No separate "no repeats in a cage" rule (the difference from killer sudoku): the
  magazine's rule text doesn't state it, so a cage's digits are only bound by the sum and
  the usual row, column and box rules. All seven samples are unique without it.

### Success finishing criteria

All 81 cells are filled AND no row, column or box repeats a digit AND every cage's
digits add up to its sum.

## Puzzle Player

### Interactions

Same as sudoku:

- Click an empty cell to select it (given cells are not selectable).
- Desktop: a radial menu around the selected cell with 1-9 and erase (X).
- Keyboard: 1-9 to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-9 and clear.
- Hovering a cell highlights its row, column and box, and its cage (a pale tint).
- Pencil-mark notes as in sudoku (note mode toggle, `n` key).
- Errors: On (live validation) marks in red: repeated digits in a row, column or box
  (as sudoku); a cage whose cells are all filled but don't add up to its sum, or whose
  filled cells already exceed it (the cage's sum turns red and its cells' digits red).
- Hint button, as sudoku: highlights the next cell whose digit can be worked out (never
  the digit); asks the player to fix conflicts first.
- On-track check, as sudoku, against the stored solution.

### Appearance

- The 9x9 sudoku board look: thin grid lines, thick 3x3 box lines and perimeter, white
  cells. Givens bold black, player digits grey (same as sudoku).
- Cages: a dashed outline inset ~8% inside the cage's cells, drawn along every side of a
  cell that borders another cage or the board edge, joined at corners so a cage reads as
  one outline (as printed). Drawn in the `#222`-style ink at a thin width so board themes
  recolor it.
- Cage sums: small (~22% of a cell) bold ink numbers in the top-left corner of the cage's
  first cell, on a white knockout so the dashed outline doesn't cross them. Givens and
  player digits keep the cell centre; pencil notes skip the top-left note slot's corner
  where a sum sits (notes are drawn slightly smaller there, as kakuro-style boards do).
- Implementation: `FramedSudokuBoard.tsx` is `SudokuBoard` with a cage overlay and the
  cage checks from `framedSudokuRules.ts` (cages from the walls, cage sum conflicts); the
  hint asks the solver for type 65.

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`, as sudoku. Only cells with
hint = 0 count; a cell counts once it holds any digit 1-9.

## Solver

`player/solver/src/plugins/framed-sudoku/` (type 65): gate, stored solution and hints.
The sudoku-family ladder over the standard 9x9 geometry plus the cages as **sum
constraints**: the gate model and the contradiction rung's propagation drop, from each
cage cell, digits that no completion of the cage can reach (the remaining cells' smallest
and largest possible totals, with sudoku distinctness among cells that share a unit), and
a **cage** rung (after hidden singles) places a cage's last empty cell from the sum, and
keeps in each cage cell only digits that appear in some combination fitting the sum.
`solution_repr` is `{ hints }`, as sudoku, which drives the on-track check on web and
Android. Android's `FramedSudokuHinter` replays the TS sequence (parity fixture
`framed_sudoku_hints.txt`). All seven samples must prove unique and play from empty to solved
by hints alone.

## Puzzle Editor

### Interactions

- The player board look (cages and sums drawn), every cell editable. Board is always 9x9.
- Mode chips: **Digits** and **Cages**.
  - *Digits*: click a cell to select it, then type 1-9 to set a given, Backspace/0 to
    clear.
  - *Cages*: click near a cell edge to toggle the cage wall on it (free edits: a
    half-drawn wall or an unsummed cage is allowed mid-edit). Click a cell to select it,
    then type a number (up to three digits) to set that cell's sum; Backspace clears
    it.
- Format problems (the API's `semanticChecks`) are listed above the board, their cells
  marked red, and block saving: a dangling wall inside a cage; a cage with no sum; a cage
  with two or more sums; a sum not on its cage's first cell (reading order).
- Misread warnings (overridable): givens that repeat in a row, column or box; a sum
  its cage can't reach (below k or above 9k for k cells); givens in a cage that exceed its sum, or a
  cage full of givens that misses it; the sums of a fully summed board not adding up to
  405 (nine rows of 1-9, so any single misread sum shows); no givens and no cages.
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON
  textarea to fix it.

## Puzzle Parser

- Solid grid lines: `grid_utils.rectify_board` (flattened as every parser), then
  `find_grid_lines` for the 10x10 lines; the board must be 9x9. The dashed outlines sit
  0.1 cell beside the thin rulings, and on board 5 the shared `flatten.py` trace took
  them (and print above and below the board) for rulings and bent a flat board; three
  general fixes there: a chain of runs wider than 0.6 cell in one strip whose two
  halves' strongest runs are a cell apart is split into two lines; a line only moves
  toward a cell from its neighbours when both neighbours agree where; and for the first
  and last line the distance to the neighbour that allows that move counts from the
  group's nearest run (unless its strongest run is two cells out, a line of its own),
  so a page header bar above the board that out-inks the border (board 7) no longer
  becomes the top line and cuts the top row's sums off. That last fix also lets the
  trace straighten diagonal sudoku board 3, which fell back to the plain warp before;
  its last column comes out ~5% narrow, so that test's evenness bound went from 9% to
  11%. The grid found by projection can
  still sit a dash's width off a ruling, so each wall scan first re-finds the ruling
  beside the side (the most inked row or column within 0.08 cell: a solid ruling is ink
  almost all along, a dashed outline about half) and measures insets from it.
- **Cage walls** are not thick borders, so this is not `classify_border_thickness`: each
  cage is outlined by a thin dashed line ~6% of a cell inside its cells. For each cell
  side, the parser scans strips parallel to the side at increasing inset (from the grid
  line to ~20% of a cell) and counts ink/paper transitions along the strip; a dashed line
  gives many short runs, while a solid grid or box line, blank paper or a digit stroke
  give few. The side of a cell near the sum (top, left) is sampled away from the
  top-left corner. An edge between two cells is a wall when the two facing sides
  together read as dashed. Next to a thick box line the dash sits close to the line, so
  transitions (not a dark-to-light valley) are what tell it apart.
- **Sums** (read first): small digits in the top-left corner, read only on each cage's
  first cell in reading order (known from the walls; every other cell is left empty).
  `read_cells` on a `crop_cell` corner crop (0.36 x 0.55 cell) with only the sum's ink
  kept: the cell's top and left lines (straight ink spanning the crop along those
  edges) go, the given beneath (bold strokes, about twice a sum's, entering from the
  crop's right or bottom edge; the sum often touches its top) goes, and short or thin
  ink (dashes, a line's rim) goes. `allow_multi_digits=True`.
- **Givens**: large centred digits. `read_cells` on `crop_cell` crops with a read sum's
  corner blanked to white, `allow_multi_digits=False`, `max_value=9`. Both go through
  EasyOCR (type id in `_OCR_TYPES`).
- Known misreads, pinned in the test: a sum printed against the thick border is clipped
  by the warp (6 read as 5, 8 as 3), and a 19 whose 9 fuses with the given's
  top bar reads 10. Each leaves the board's sums off 405, which the editor warns about.
- Validates: 9x9 hints 0-9, 9x9 sums 0-405, `edges.h` 8x9 and `edges.v` 9x8 of 0/1. A
  misread wall or sum shows as a format problem in the editor; it is not a parse failure.
- All seven samples pinned in `parsers/tests/test_framed_sudoku_parser.py` against
  `framed-sudoku-board-{1..7}.canon.json`, at full size and at the Android upload size
  (2000px long side): walls exactly, givens exactly, sums but the known misreads.

## Android

- **Player**: `FramedSudokuEngine` (type 65) reuses `SudokuEngine`'s answer, progress,
  restore and notes (same `hints` keys), and adds the cage checks for completion and
  live validation. `FramedSudokuBoard` draws the sudoku board with the dashed cage
  outlines and sums on `ZoomableBoard`; digit bar, notes and Hint as sudoku
  (`FramedSudokuHinter`, replaying the TS ladder).
- **Admin authoring**: authoring type `FRAMED_SUDOKU` (`FramedSudokuAuthoring`). A parsed
  photo becomes a draft reviewed in `FramedSudokuEditor` on the player board: mode chips
  *Digits* (tap a cell, pick from the digit bar) and *Cages* (tap near an edge to toggle
  its wall; tap a cell's middle to select it and type its sum on the number pad).
  Format problems as the web editor (block creating); overridable warnings as the web
  editor. Mini board: dashed cages, sums and givens, framed red on problems.

# Misc

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. This applies to `userValues`,
`initialUserValues` and `onValuesChange`.
