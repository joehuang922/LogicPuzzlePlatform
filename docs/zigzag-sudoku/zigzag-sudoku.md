# Zigzag Sudoku

**Puzzle Type ID:** 52

Japanese name: ジグザグ数独.

## Question structure description

A 9x9 sudoku grid whose 3x3 boxes are replaced by nine irregular rooms ("zigzag"
rooms), each of exactly 9 orthogonally connected cells, outlined by thick walls. Some
cells hold a given digit (1-9); the rest are empty. The board is always 9x9.

### Canonical JSON structure

Sample board 1 (Question 179):

```json
{
  "hints": [
    [8,0,0,1,3,0,9,0,0],
    [0,0,5,0,6,2,0,7,3],
    [0,9,0,4,0,8,0,3,0],
    [0,1,4,0,8,0,6,9,0],
    [7,0,3,0,0,0,4,0,5],
    [0,3,1,0,7,0,2,8,0],
    [0,2,0,3,0,6,0,4,0],
    [9,7,0,8,4,0,5,0,0],
    [0,0,8,0,9,1,0,0,2]
  ],
  "edges": {
    "h": [
      [0,0,1,0,0,0,1,0,1],
      [0,0,1,0,1,1,1,0,0],
      [0,1,1,1,0,0,0,1,0],
      [1,0,1,1,0,1,1,0,0],
      [0,0,1,1,0,1,1,0,1],
      [0,1,0,0,0,1,1,1,0],
      [0,0,1,1,1,0,1,0,0],
      [1,0,1,0,0,0,1,0,0]
    ],
    "v": [
      [0,0,1,0,0,1,0,0],
      [0,1,0,0,0,0,1,1],
      [0,0,1,1,1,0,0,1],
      [1,0,0,1,1,0,1,0],
      [0,1,0,0,0,0,1,0],
      [0,1,0,1,1,0,0,1],
      [1,0,0,1,1,1,0,0],
      [1,1,0,0,0,0,1,0],
      [0,0,1,0,0,1,0,0]
    ]
  }
}
```

- `hints`: 9x9 (`hints[row][col]`). `0` = empty, `1-9` = given digit.
- `edges.h`: 8 rows x 9 — `h[r][c] = 1` is a wall between `(r, c)` and `(r+1, c)`.
- `edges.v`: 9 rows x 8 — `v[r][c] = 1` is a wall between `(r, c)` and `(r, c+1)`.
- The board perimeter is an implicit wall (same wall convention as ripple-effect and
  minus-room).
- Format rule (hard block, enforced by the API's `semanticChecks` and the editors): the
  walls split the board into exactly 9 rooms of exactly 9 cells each, and every wall
  separates two different rooms (no dangling wall segment inside a room).

This sample has exactly one solution (checked by brute force). All three samples are
pinned as `zigzag-sudoku-board-{1,2,3}.canon.json`; each has exactly one solution.

### Sample images

- [zigzag-sudoku-board-1.jpg](zigzag-sudoku-board-1.jpg) — Question 179 (photo; page text
  above, a neighbouring page's edge on the left).
- [zigzag-sudoku-board-2.jpg](zigzag-sudoku-board-2.jpg) — Question 188 (photo; the bottom
  row of the previous board is cut off at the top of the page — the parser must not pick
  it).
- [zigzag-sudoku-board-3.jpg](zigzag-sudoku-board-3.jpg) — Question 178 (photo; the next
  question's header and fingers at the bottom).

## Answer structure description

The fully filled grid: givens plus the player's digits (same shape as sudoku's answer).

### Canonical JSON structure

```json
{
  "hints": [
    [8,5,6,1,3,7,9,2,4],
    [1,4,5,9,6,2,8,7,3],
    [2,9,7,4,5,8,1,3,6],
    [3,1,4,2,8,5,6,9,7],
    [7,8,3,6,2,9,4,1,5],
    [6,3,1,5,7,4,2,8,9],
    [5,2,9,3,1,6,7,4,8],
    [9,7,2,8,4,3,5,6,1],
    [4,6,8,7,9,1,3,5,2]
  ]
}
```

- `hints`: 9x9 with every cell 1-9.

## Rules

- Fill every empty cell with a digit from 1 to 9.
- Each row and each column contains every digit 1-9 exactly once.
- Each room (the irregular areas outlined by thick lines) contains every digit 1-9
  exactly once.

### Success finishing criteria

All 81 cells are filled AND no row, column or room repeats a digit.

## Puzzle Player

### Interactions

Same as sudoku:

- Click an empty cell to select it (given cells are not selectable).
- Desktop: a radial menu around the selected cell with 1-9 and erase (X).
- Keyboard: 1-9 to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-9 and clear.
- Hovering a cell highlights its row, column and room peers.
- Conflicts (duplicate digits in a row, column or room) are shown in red with live
  validation on.
- Pencil-mark notes as in sudoku (note mode toggle, `n` key).
- Hint button, as sudoku: highlights the next cell whose digit can be worked out (never
  the digit); asks the player to fix conflicts first.

### Appearance

- The sudoku board look, with the 3x3 box lines replaced by the room walls: thin grid
  lines everywhere, thick lines on room walls and the perimeter. White cells.
- Givens bold black, player digits grey (same as sudoku).
- Implementation: `ZigzagSudokuBoard.tsx` is `SudokuBoard` with `edges`; the rooms
  (`zigzagRooms` from `@puzzle/solver`) replace the boxes in `sudokuRules` (peers,
  conflicts) and the hint asks the solver for type 52. Format problems and the room map
  for the editor are in `zigzagSudokuRules.ts`.

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`. Only cells with hint = 0
count; a cell counts once it holds any digit 1-9.

## Solver

`player/solver/src/plugins/zigzag-sudoku/` (type 52): gate, stored solution and hints.
The sudoku-family ladder runs over a 9x9 geometry whose box units are the rooms
(a `jigsaw` geometry in `plugins/sudoku/units.ts`): singles, locked candidates
(pointing/claiming between rooms and lines), naked pairs, contradiction. `solution_repr`
is `{ hints }`, as sudoku, which drives the on-track check on web and Android.
The gate model is the shared `UnitModel` (`plugins/sudoku/unitModel.ts`, also behind
unequal sudoku) over that geometry. All three samples prove unique and play from empty
to solved by hints alone (`model.test.ts`); Android's `ZigzagSudokuHinter` replays the
TS sequence on all three (`ZigzagSudokuHinterTest`, fixture
`zigzag_sudoku_hints.txt`).

## Puzzle Editor

### Interactions

- The player board look, every cell editable.
- Click a cell to select it, then type 1-9 to set a given, or Backspace/0 to clear.
- Click near a cell edge (on the line between two cells) to toggle a wall there.
- Board is always 9x9 — no resizing.
- Format problems, listed above the board and marked on it, block saving: the rooms are
  not 9 rooms of 9 cells (a room's size is shown on its cells when wrong), or a wall
  segment has the same room on both sides. Walls may be edited freely while invalid.
- Givens that repeat a digit in a row, column or room are marked red (a likely misread;
  a warning, not a block).
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON
  textarea to fix it.

## Puzzle Parser

- Solid grid lines: find the board's outer border (the largest near-square contour),
  rectify it with `grid_utils.rectify_board` (flattened as every parser), then
  `detect_grid_lines` for the 10x10 lines.
- Photos show other boards' fragments (board 2: the previous question's last row at the
  top) and page frames; the board is the largest square-ish contour with a 9x9 lattice.
- Walls: `grid_utils.classify_border_thickness(warped_gray, grid)`.
- Givens: `cell_ocr.read_grid_clues` with `allow_multi_digits=False`, `max_value=9`, no
  zero.
- Validates: 9x9 hints 0-9, `edges.h` 8x9 and `edges.v` 9x8 of 0/1. A misread wall shows
  as a format problem in the editor.
- On all three photos the warp cuts the board's top border off: the adaptive threshold
  sees no line at the image edge, and the shared `_border_follow_ink` used to snap the
  top line onto the first row's digit tops (0.1 cell low), so the OCR crop cut board 1's
  top-left 8 into a 6. It now keeps the image edge when the inward peak has under half
  a border line's ink (`grid_utils._BORDER_MIN_INK`), for every parser.
- All three samples parse exactly (walls and givens) at full size and at the Android
  upload size (2000px long side), pinned in `parsers/tests/test_zigzag_sudoku_parser.py`.

## Android

- **Player**: `ZigzagSudokuEngine` (type 52) reuses `SudokuEngine`'s answer, progress,
  restore and notes (same `hints` keys), with room units for conflicts and completion.
  `ZigzagSudokuBoard` draws the sudoku board with room walls on `ZoomableBoard`; digit bar,
  notes and Hint as sudoku (`ZigzagSudokuHinter`, replaying the TS ladder).
- **Admin authoring**: authoring type `ZIGZAG_SUDOKU` (`ZigzagSudokuAuthoring`). A parsed
  photo becomes a draft reviewed in `ZigzagSudokuEditor` on the player board: mode chips
  *Digits* (tap a cell, pick from the digit bar) and *Walls* (tap near an edge to toggle
  it). Format problems as the web editor (block creating); overridable warning: repeated
  givens, no givens. Mini board: thick walls and givens, framed red on problems.

# Misc

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. This applies to `userValues`,
`initialUserValues` and `onValuesChange`.
