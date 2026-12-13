# Diagonal Sudoku

**Puzzle Type ID:** 63

Japanese name: 対角線数独 (the magazine calls it 対角線ナンプレ).

## Question structure description

A standard 9x9 sudoku (3x3 boxes outlined by thick lines) whose two main diagonals are
drawn corner to corner as dotted lines. Some cells hold a given digit (1-9); the rest are
empty. The diagonals are part of the type, not the canon: every board has both, and the
board is always 9x9.

### Canonical JSON structure

Sample board 1 (Question 250):

```json
{
  "hints": [
    [0,0,0,0,0,7,2,0,0],
    [8,0,6,5,0,2,1,0,0],
    [5,0,0,3,8,0,0,0,0],
    [0,0,8,0,9,0,0,4,5],
    [0,0,2,7,0,8,9,0,0],
    [6,5,0,0,3,0,8,0,0],
    [0,0,0,0,2,5,0,0,1],
    [0,0,7,9,0,3,5,0,2],
    [0,0,5,8,0,0,0,0,0]
  ]
}
```

- `hints`: 9x9 (`hints[row][col]`). `0` = empty, `1-9` = given digit.
- Same shape as a 9x9 sudoku canon, without `room_width` / `room_height`.
- The main diagonal is the cells `(i, i)`; the anti-diagonal is `(i, 8 - i)`. The centre
  cell `(4, 4)` is on both.

All three samples are pinned as `diagonal-sudoku-board-{1,2,3}.canon.json`; each has
exactly one solution under the diagonal rule, and more than one without it (so the
diagonals matter). No sample has a given on a diagonal cell.

### Sample images

- [diagonal-sudoku-board-1.jpg](diagonal-sudoku-board-1.jpg) — Question 250 (photo; the
  next question's header at the bottom, a neighbouring page's edge on the right).
- [diagonal-sudoku-board-2.jpg](diagonal-sudoku-board-2.jpg) — Question 251 (photo; page
  text above, the neighbouring page's board edge on the left).
- [diagonal-sudoku-board-3.jpg](diagonal-sudoku-board-3.jpg) — Question 252 (photo; the
  previous board's bottom row is cut off at the top — the parser must not pick it).
- [diagonal-sudoku-rules.jpg](diagonal-sudoku-rules.jpg) — the magazine's rule page
  (対角線上のマスにも、それぞれ1〜9が入ります).

## Answer structure description

The fully filled grid: givens plus the player's digits (same shape as sudoku's answer).

### Canonical JSON structure

Solution of sample board 1:

```json
{
  "hints": [
    [3,9,4,6,1,7,2,5,8],
    [8,7,6,5,4,2,1,9,3],
    [5,2,1,3,8,9,7,6,4],
    [7,1,8,2,9,6,3,4,5],
    [4,3,2,7,5,8,9,1,6],
    [6,5,9,1,3,4,8,2,7],
    [9,8,3,4,2,5,6,7,1],
    [1,4,7,9,6,3,5,8,2],
    [2,6,5,8,7,1,4,3,9]
  ]
}
```

- `hints`: 9x9 with every cell 1-9.

## Rules

- Fill every empty cell with a digit from 1 to 9.
- Each row, each column and each 3x3 box contains every digit 1-9 exactly once.
- Each of the two main diagonals (drawn as dotted lines) also contains every digit 1-9
  exactly once.

### Success finishing criteria

All 81 cells are filled AND no row, column, box or diagonal repeats a digit.

## Puzzle Player

### Interactions

Same as sudoku:

- Click an empty cell to select it (given cells are not selectable).
- Desktop: a radial menu around the selected cell with 1-9 and erase (X).
- Keyboard: 1-9 to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-9 and clear.
- Hovering a cell highlights its peers: row, column, box, and the diagonal(s) when the
  cell is on one.
- Conflicts (duplicate digits in a row, column, box or diagonal) are shown in red with
  live validation on.
- Pencil-mark notes as in sudoku (note mode toggle, `n` key).
- Hint button, as sudoku: highlights the next cell whose digit can be worked out (never
  the digit); asks the player to fix conflicts first.
- On-track check, as sudoku, against the stored solution.

### Appearance

- The 9x9 sudoku board look: thin grid lines, thick 3x3 box lines and perimeter, white
  cells. Givens bold black, player digits grey (same as sudoku).
- The two diagonals: dotted grey lines from corner to corner, drawn under the digits and
  highlights' text (a `#bbb`-style grid neutral, so board themes recolor it).
- Implementation: `DiagonalSudokuBoard.tsx` is `SudokuBoard` with the two diagonals as
  extra units in `sudokuRules` (peers, conflicts) and a diagonal overlay; the hint asks
  the solver for type 63.

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`. Only cells with hint = 0
count; a cell counts once it holds any digit 1-9.

## Solver

`player/solver/src/plugins/diagonal-sudoku/` (type 63): gate, stored solution and hints.
The sudoku-family ladder runs over a 9x9 geometry with the 27 standard units plus the two
diagonals as extra units: singles (a hidden single may come from a diagonal), locked
candidates (including box/diagonal and line/diagonal intersections), naked pairs,
contradiction. `solution_repr` is `{ hints }`, as sudoku, which drives the on-track check
on web and Android. The gate model is the shared `UnitModel` over that geometry. All
three samples prove unique and play from empty to solved by hints alone (`model.test.ts`,
singles only); Android's `DiagonalSudokuHinter` replays the TS sequence
(`DiagonalSudokuHinterTest`, fixture `diagonal_sudoku_hints.txt`).

## Puzzle Editor

### Interactions

- The player board look (diagonals drawn), every cell editable.
- Click a cell to select it, then type 1-9 to set a given, or Backspace/0 to clear.
- Board is always 9x9 — no resizing, no walls.
- No format problems beyond the JSON shape (9x9 of 0-9).
- Givens that repeat a digit in a row, column, box or diagonal are marked red (a likely
  misread; a warning, not a block). Same for "no givens".
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON
  textarea to fix it.

## Puzzle Parser

- Solid grid lines: find the board's outer border (the largest near-square contour with a
  9x9 lattice), rectify it with `grid_utils.rectify_board` (flattened as every parser),
  then `detect_grid_lines` for the 10x10 lines.
- Photos show other boards' fragments (board 3: the previous question's last row at the
  top; board 2: a neighbouring page's board edge on the left) and the next question's
  header; the board is the largest square-ish contour.
- The dotted diagonals are rows of small grey squares crossing 17 cells. They don't
  disturb the lattice (`find_grid_lines` looks for horizontal and vertical lines), but
  they made the shared OCR read empty diagonal cells as digits (7 of them on board 3):
  their contrast clears the blank test. Fixed for every parser in `recognition.py`: a
  clue glyph must stand at least `_GLYPH_MIN_CROP_HEIGHT` (0.3) of the crop; ink that
  is only shorter pieces (a square ~0.12, the crossing cluster ~0.25; the smallest
  digits ~0.5) reads empty. A given on a diagonal cell keeps the squares around it;
  none of the samples has one.
- Givens: `cell_ocr.read_grid_clues` with `allow_multi_digits=False`, `max_value=9`, no
  zero. Type 63 goes in `_OCR_TYPES` and in the single-digit list in CLAUDE.md.
- No walls to read: the 3x3 boxes are fixed.
- All three samples parse exactly at full size and at the Android upload size (2000px
  long side), pinned in `parsers/tests/test_diagonal_sudoku_parser.py`.

## Android

- **Player**: `DiagonalSudokuEngine` (type 63) reuses `SudokuEngine`'s answer, progress,
  restore and notes (same `hints` keys), with the diagonals as extra units for conflicts
  and completion. `DiagonalSudokuBoard` draws the sudoku board with the dotted diagonals
  (themed grid grey) on `ZoomableBoard`; digit bar, notes and Hint as sudoku
  (`DiagonalSudokuHinter`, replaying the TS ladder).
- **Admin authoring**: authoring type `DIAGONAL_SUDOKU` (`DiagonalSudokuAuthoring`). A
  parsed photo becomes a draft reviewed in `DiagonalSudokuEditor` on the player board: tap
  a cell, pick a digit from the digit bar (or clear). No mode chips, no resizing. No
  format problems; overridable warnings: repeated givens (row, column, box or diagonal),
  no givens. Mini board: box lines, diagonals and givens, framed red on problems.
- Not a picture puzzle: no thumbnail or preview.

# Misc

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. This applies to `userValues`,
`initialUserValues` and `onValuesChange`.
