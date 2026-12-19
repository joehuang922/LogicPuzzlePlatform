# Calc Sudoku

**Puzzle Type ID:** 66

Japanese name: 演算ナンプレ.

## Question structure description

A generalisation of [unequal sudoku](../unequal-sudoku/unequal-sudoku.md): an N x N
sudoku grid (the standard 9x9 with 3x3 boxes in print), digits 1-N, some cells holding a
given digit. Between some orthogonally adjacent cells sits one clue:

- an inequality sign (`<`, `>`, `∧`, `∨`): its point faces the smaller cell, as unequal
  sudoku;
- a **sum** (a plain number, e.g. `11`): the two cells add up to it;
- a **difference** (a number with a minus sign, e.g. `-3`): the two cells differ by that
  much, in either order (`-3` fits 5|8 and 9|6 alike).

Unlike unequal sudoku, most neighbouring pairs carry no clue, and a pair without one is
unconstrained (no "every pair is marked" rule, no negative constraint).

In print the cells are separate boxed squares with gaps between them, laid out exactly as
unequal sudoku; the 3x3 boxes show only as faint shading of the gap background. A sign or
a number sits centred in its gap. Numbers are small bold digits, smaller than the givens
inside the cells.

### Board shape

The same shape fields as unequal sudoku (`room_width` / `room_height`, `boxes`; the
shared sudoku-family `Dims`): no fields is the standard 9x9 with 3x3 boxes; `room_*`
gives other box shapes (N = their product); `"boxes": false` drops boxes (N = side of
`hints`). N runs 4-9. Both samples are standard 9x9.

### Canonical JSON structure

Sample board 1 (Question 68):

```json
{
  "hints": [
    [0,0,0,0,3,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [4,0,0,0,0,0,0,0,1],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,4,0,0,0,0]
  ],
  "right": [
    [0,0,2,0,1,2,0,0],
    [1,0,0,0,0,0,0,0],
    [1,1,0,0,0,2,0,0],
    [0,0,2,0,2,0,0,0],
    [0,0,1,2,0,0,1,0],
    [0,2,0,0,2,0,0,0],
    [0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,2,0],
    [0,0,0,2,0,0,2,0]
  ],
  "down": [
    [0,0,0,0,0,0,0,0,0],
    [0,0,1,0,0,0,2,0,0],
    [0,0,0,2,0,0,0,2,2],
    [1,0,2,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,2,1,0,0,1],
    [2,0,0,0,0,2,0,1,2],
    [0,0,0,2,0,0,0,0,0]
  ],
  "right_num": [
    [0,0,0,0,0,0,0,16],
    [0,0,10,0,9,0,9,0],
    [0,0,0,-3,0,0,0,0],
    [0,-3,0,0,0,0,0,0],
    [0,0,0,0,8,0,0,0],
    [0,0,6,0,0,0,9,0],
    [0,0,0,-3,0,0,10,0],
    [-1,0,0,0,0,-6,0,0],
    [0,0,0,0,0,0,0,0]
  ],
  "down_num": [
    [0,0,0,0,0,0,-2,0,0],
    [0,0,0,0,0,0,0,0,0],
    [3,0,15,0,0,9,0,0,0],
    [0,-6,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,0,0,0],
    [0,0,0,0,0,0,-3,10,0],
    [0,0,0,0,-4,0,-3,0,0],
    [-3,0,0,0,0,0,0,0,0]
  ]
}
```

- `hints`, `right`, `down`: exactly unequal sudoku's. `hints[row][col]` 0 = empty, 1-N =
  given. `right` (N x N-1) is the sign between `(row, col)` and `(row, col+1)`, `down`
  (N-1 x N) between `(row, col)` and `(row+1, col)`; `0` = no sign, `1` = this cell
  smaller (`<` / `∧`), `2` = this cell larger (`>` / `∨`).
- `right_num` (N x N-1), `down_num` (N-1 x N): the number in the same gap. `0` = none,
  a positive value = sum (3 to 2N-1), a negative value = difference, stored as printed
  (`-1` to `-(N-1)`).
- `right_num` / `down_num` may be omitted (an all-zero board, i.e. a plain unequal
  sudoku with sparse signs).
- A gap holds at most one clue: a gap with both a sign and a number is a format problem
  (rejected by the API's `semanticChecks`, blocked in the editors), as are arrays that
  don't fit the N x N board, givens above N, and numbers outside the ranges above.

Sample board 2 (Question 65) is [calc-sudoku-board-2.canon.json](calc-sudoku-board-2.canon.json).
Both samples have exactly one solution (CP-SAT), with differences read as absolute.

### Sample images

- [calc-sudoku-board-1.jpg](calc-sudoku-board-1.jpg) — Question 68 (photo; the previous
  board's bottom row shows at the top, a banner at the bottom)
- [calc-sudoku-board-2.jpg](calc-sudoku-board-2.jpg) — Question 65 (photo; the previous
  answer strip at the top, the neighbouring board cut off at the left edge)

## Answer structure description

The fully filled grid, as sudoku / unequal sudoku:

```json
{
  "hints": [
    [5,4,8,1,3,6,2,7,9],
    [3,6,1,9,2,7,4,5,8],
    [2,7,9,5,8,4,1,3,6],
    [1,9,6,3,7,5,8,2,4],
    [4,3,5,8,6,2,7,9,1],
    [7,8,2,4,9,1,3,6,5],
    [8,1,3,2,5,9,6,4,7],
    [6,5,4,7,1,3,9,8,2],
    [9,2,7,6,4,8,5,1,3]
  ]
}
```

## Rules

- Fill every empty cell with a digit from 1 to N.
- Each row, column and box (if the board has boxes) contains every digit 1-N once.
- Every sign holds: the cell it points at holds the smaller digit.
- Every plain number between two cells is their sum.
- Every negative number between two cells is their difference: the two digits differ by
  its absolute value, in either order.
- Neighbours with no clue between them are unconstrained.

### Success finishing criteria

All cells filled AND no row, column or box repeats a digit AND every sign, sum and
difference holds.

## Puzzle Player

### Interactions

Same as unequal sudoku (shared `GapSudokuBoard`): select an empty cell; radial menu
(desktop), keyboard 1-N / Backspace / Escape, digit bar (mobile); peer highlight; pencil
notes; Hint button (next cell whose digit can be deduced, never the digit). With live
validation on, duplicates are red, and a sign, sum or difference whose two filled cells
break it turns red.

### Appearance

Unequal sudoku's print layout (`gapGrid.tsx`): separate white squares, gaps holding the
clues, box backing plates in two alternating tints. Signs drawn as unequal sudoku's
chevrons. Sums and differences are small bold numbers centred in their gap (difference
with its minus sign, as printed), sized to fit the gap.

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`, as unequal sudoku.

### Android

- `CalcSudokuEngine` (type 66) reuses `SudokuEngine`'s answer, progress and restore (same
  keys) and adds the sign / sum / difference checks; `CalcSudokuBoard` draws on the
  shared `GapSudokuBoard.kt`. Digit bar, pencil notes and Hint as unequal sudoku
  (`CalcSudokuHinter`, parity with the TS engine).

## Solver

`player/solver/src/plugins/calc-sudoku/` (type 66): gate, stored solution, hints. The
sudoku-family ladder's pair relations (`plugins/sudoku/units.ts`, already smaller /
larger / adjacent / apart) gain **sum k** and **difference k**: candidates keep a digit
only if the other cell has a partner digit (`d + e = k`, `|d - e| = k`), in candidate
filtering and propagation (`relationKeep`), plus a depth-1 `arithmetic` rung after
`joint` that drops a digit with no partner left in the other cell's candidates. `solution_repr` is
`{ hints }`. Both samples should prove unique and play to solved by hints.

## Puzzle Editor

### Interactions

- Unequal sudoku's editor: size (4x4-9x9) and box selectors, print layout.
- Click a cell, type 1-N to set a given, Backspace/0 to clear.
- Click a gap to select it and cycle its sign none → `<` → `>` → none (`∧` / `∨`
  vertically). With a gap selected, typing digits (up to two; `-` first for a
  difference) sets its number; Backspace clears it. Setting a number clears the gap's
  sign and vice versa, so a gap never holds both.
- Givens that repeat a digit or break a clue are marked red (a likely misread,
  overridable). Format problems (listed above) are listed and block saving.

### Android admin

- Authoring type `CALC_SUDOKU`: a parsed photo becomes a `CalcSudokuDraft` reviewed in
  `CalcSudokuEditor` on the player board; a tap near a gap selects it and cycles its sign,
  and the digit bar (with a `−` key and clear) sets its number. Box chips as unequal
  sudoku. Format problems block creating; warnings (givens that repeat or break a clue,
  no clues) are overridable.

## Puzzle Parser

`parsers/src/puzzle_parsers/calc_sudoku/` (type 66, in `_OCR_TYPES`).

- Reuses unequal sudoku's square-lattice detector (`unequal_sudoku/grid_detector.py`):
  no grid lines; find the N x N lattice of separate squares among the page's other
  squares (previous board, answer strip, 1-9 number bar). Boxes as unequal sudoku (3x3
  on a 9x9). The detector tolerates a few missing squares (up to 6%, every row and
  column still holding two): on sample 2 the gap shading eats three squares' outlines,
  and each missing square is fitted from its row and column.
- Givens: each square through `cell_ocr.crop_cell` + `read_cells`
  (`allow_multi_digits=False`, max N).
- Gaps: each gap's ink (the space between two squares, widened slightly into their
  margins) is classified geometrically. One blob with a chevron's aspect that fits a V
  drawn in its box (IoU ≥ 0.5) is a sign, read with unequal sudoku's direction test.
  Anything else is a number: a flat, short blob left of the digits is a minus sign.
  The digits are cropped tight and framed at 60% of the crop's height (EasyOCR reads a
  tall, narrow gap crop as 0), then go through one `read_cells` call
  (`allow_multi_digits=True`, max 2N-1). Range checks (sum 3..2N-1, difference 1..N-1)
  reject misreads.
- Both samples parse exactly, pinned in `tests/test_calc_sudoku_parser.py` at full
  and Android size (2000px), the numbers with live EasyOCR.

# Misc

## Coordinate convention

Player values are keyed `"col,row"` (x,y), as sudoku.
