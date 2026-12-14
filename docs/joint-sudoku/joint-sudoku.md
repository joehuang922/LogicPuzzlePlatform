# Joint Sudoku

**Puzzle Type ID:** 64

Japanese name: ジョイント数独 (printed as ジョイントナンプレ in ナンプレランド's
バラエティナンプレ pages).

## Question structure description

An N x N grid with no boxes (rows and columns only); digits run 1-N. N runs from 4 to 9
(the magazine's boards are 7x7). Some cells hold a given digit. Between some
orthogonally adjacent cells sits a short thick bar, a **joint**: the two joined cells hold
consecutive digits (they differ by exactly 1). Two neighbours **without** a joint never
hold consecutive digits: every consecutive pair on the board is marked.

In print the cells are separate boxed squares with gaps between them, and a joint is a
short thick bar across the gap joining the two squares' facing sides, as unequal sudoku
prints its signs. There is no shading and no box structure.

### Canonical JSON structure

Sample board 1 (Question 69):

```json
{
  "hints": [
    [2,0,0,7,0,0,1],
    [0,3,0,0,0,5,0],
    [0,0,2,4,7,0,0],
    [1,0,6,0,5,0,4],
    [0,0,0,1,0,0,0],
    [7,0,0,0,0,0,3],
    [0,4,0,2,0,1,0]
  ],
  "right": [
    [0,0,0,0,0,0],
    [1,0,1,0,0,0],
    [0,1,0,0,0,0],
    [0,1,0,0,0,0],
    [1,0,0,0,1,0],
    [1,0,0,0,0,1],
    [0,1,0,1,0,0]
  ],
  "down": [
    [0,0,0,1,0,1,1],
    [1,0,0,0,0,0,0],
    [0,0,0,1,0,1,0],
    [0,0,0,0,1,0,1],
    [0,0,0,0,0,0,0],
    [1,0,0,0,1,0,0]
  ]
}
```

- `hints`: N x N (`hints[row][col]`). `0` = empty, `1-N` = given digit.
- `right`: N rows x N-1 (`right[row][col]`): `1` = a joint between cell `(row, col)` and
  its right neighbour `(row, col+1)`, `0` = none.
- `down`: N-1 rows x N (`down[row][col]`): `1` = a joint between cell `(row, col)` and
  the cell below it `(row+1, col)`, `0` = none.

The same `hints` / `right` / `down` layout as unequal sudoku, with values 0/1. N is the
side of `hints`. The API (`semanticChecks`) rejects a canon whose arrays don't fit one
N x N board or whose givens exceed N.

Sample board 2 (Question 70) is [joint-sudoku-board-2.canon.json](joint-sudoku-board-2.canon.json).

Both samples have exactly one solution (CP-SAT). Board 2 has two solutions if unjoined
neighbours may be consecutive, which confirms the "no joint, not consecutive" rule.

### Sample images

- [joint-sudoku-board-1.jpg](joint-sudoku-board-1.jpg) — Question 69 (photo; the next
  question's header shows at the bottom)
- [joint-sudoku-board-2.jpg](joint-sudoku-board-2.jpg) — Question 70 (photo of a slightly
  curved page; Japanese text above, a banner below)
- [joint-sudoku-rules.jpg](joint-sudoku-rules.jpg) — the magazine's rules box with a 5x5
  example and its solution: joined cells hold consecutive digits; unjoined neighbours
  may not; a run of three or more joined cells in a line is consecutive in the same way.

## Answer structure description

The fully filled grid: givens plus the player's digits.

### Canonical JSON structure

```json
{
  "hints": [
    [2,5,3,7,4,6,1],
    [4,3,7,6,1,5,2],
    [5,1,2,4,7,3,6],
    [1,7,6,3,5,2,4],
    [3,2,4,1,6,7,5],
    [7,6,1,5,2,4,3],
    [6,4,5,2,3,1,7]
  ]
}
```

- `hints`: N x N with every cell 1-N (same shape as sudoku's answer).

## Rules

- Fill every empty cell with a digit from 1 to N.
- Each row and each column contains every digit 1-N exactly once.
- Two cells joined by a joint hold consecutive digits (they differ by 1).
- Two neighbouring cells with no joint between them do not hold consecutive digits.

### Success finishing criteria

All N x N cells are filled AND no row or column repeats a digit AND every joined pair
differs by exactly 1 AND no unjoined neighbouring pair differs by 1.

## Puzzle Player

### Interactions

Same as unequal sudoku (and sudoku):

- Click an empty cell to select it (given cells are not selectable).
- Desktop: a radial menu around the selected cell with 1-N and erase (X).
- Keyboard: 1-N to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-N and clear.
- Hovering a cell highlights its row and column.
- Pencil-mark notes as sudoku (note mode toggle, `n` key).
- Errors: On (live validation) marks in red: repeated digits in a row or column; a joint
  whose two filled cells are not consecutive (the joint turns red too); two filled
  unjoined neighbours that are consecutive (both cells red, and a thin red dash in their
  gap shows where a joint is missing).
- Hint button, as unequal sudoku: highlights the next cell whose digit can be worked out
  (never the digit). Asks the player to fix conflicts first.

### Appearance

The unequal sudoku print layout (`gapGrid.tsx`), boxless: separate white squares with
thin dark outlines on one light backing plate, gaps of ~40% of a cell. A joint is a
thick dark bar across its gap (the full gap length, ~1/4 of a cell thick), centred on the
shared side. Givens bold black, player digits grey. Unequal sudoku and joint sudoku
share one board, `GapSudokuBoard.tsx` (input, notes, Hint, layout); each supplies its
gap drawing and rule check (`JointSudokuBoard.tsx`, `jointSudokuRules.ts`).

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`, as unequal sudoku.

### Android

- `JointSudokuEngine` (type 64) reuses `SudokuEngine`'s answer, progress and restore
  (same `hints` / notes keys, the board read as boxless) and adds the joint checks.
  `JointSudokuBoard` draws joints on the shared `GapSudokuBoard` (as unequal sudoku's
  signs).
  Digit bar, pencil notes and Hint as unequal sudoku (`JointSudokuHinter`).
- Admin: authoring type `JOINT_SUDOKU`; a parsed photo becomes a draft reviewed in
  `JointSudokuEditor` on the player board with every cell editable (digit bar sets or
  clears a given); a tap within a quarter slot of a boundary toggles that gap's joint.
  The size comes from the photo; add/remove row+column buttons grow or shrink the board
  (4-9) at the bottom / right. No format problems (every edit keeps an N x N board); overridable warnings:
  "No givens", givens that repeat in a row/column, joined givens that aren't
  consecutive, unjoined neighbouring givens that are.

## Solver

`player/solver/src/plugins/joint-sudoku/` (type 64): gate, stored solution and hints, on
the sudoku-family ladder over the boxless N x N geometry. The unit geometry's sign
relations generalise to pair relations: besides `less` (unequal sudoku), a pair can be
`adjacent` (|a-b| = 1, a joint) or `apart` (|a-b| != 1, every other neighbour pair).
Candidates and the contradiction rung's propagation drop digits that break a relation
with a filled neighbour; a **joint** rung (after hidden singles) keeps in each joined
cell only digits that have a consecutive candidate across the joint. `solution_repr` is
`{ hints }`, driving the on-track check on web and Android. Android's `UnitHinter` takes
the same relations (`JointSudokuHinter`, with a TS parity fixture,
`joint_sudoku_hints.txt`). Both samples prove unique and play from empty to solved by
hints alone (naked singles throughout: the pairs with filled neighbours prune hard).

## Puzzle Editor

### Interactions

- Uses the same print-style layout as the player.
- Size selector (4x4 to 9x9). Changing the size keeps the top-left givens and joints.
- Click a cell to select it, then type 1-N to set a given, or Backspace/0 to clear.
- Click a gap between two cells to toggle its joint.
- Givens that repeat, or that break a joint (joined but not consecutive, or unjoined
  neighbours that are consecutive) are marked red (a likely misread; overridable).
- No format problems: every edit keeps an N x N board.
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON
  textarea to fix it (as the other editors do).

## Puzzle Parser

- Reuses unequal sudoku's square-lattice detector: the board is an N x N lattice of
  separate squares with gaps, so there are no grid lines to detect (no
  `detect_grid_lines`). Squares that aren't the board (the header's "Check!" circles, the
  question badge, the next question's header) must be ignored.
- Givens: `read_cells` on each square's `cell_ocr.crop_cell`, `allow_multi_digits=False`,
  no zero, max N. Type id added to `_OCR_TYPES`.
- Joints: each gap between neighbouring squares is tested for a solid dark bar across
  its middle (dark fraction of a strip along the gap's centre line, across the gap);
  an empty gap is white. Geometric, no OCR or Gemini.
- Validates: N x N hints 0-N (4 <= N <= 9), `right` N x N-1 and `down` N-1 x N of 0/1.
- Both samples pinned in `parsers/tests/test_joint_sudoku_parser.py` against
  `joint-sudoku-board-{1,2}.canon.json`, at full and Android size (2000 px long side).

# Misc

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. This applies to `userValues`,
`initialUserValues` and `onValuesChange`.
