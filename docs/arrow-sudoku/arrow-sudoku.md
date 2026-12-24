# Arrow Sudoku

**Puzzle Type ID:** 72

Japanese name: アローナンプレ (ナンプレプラザ, "バラエティスタジアム" pages).

Not incubating. Not a picture puzzle.

## Question structure description

A standard 9x9 sudoku (thin cell lines, thick 3x3 box lines) with a few **arrows** on top.
An arrow starts at a **circle** that fills one cell and runs as a thin line through cell
centres, stepping to any of the 8 neighbouring cells (straight or diagonal) and turning only
at cell centres. It ends in a filled arrowhead in its last cell. An arrow may cross box
lines. Some cells hold a given digit (1-9). In all three samples the circles and the arrow
cells are empty, but a given there is allowed.

### Canonical JSON structure

Sample board 1 (Question 109):

```json
{
  "hints": [
    [0,0,0,9,8,0,0,0,7],
    [0,0,0,6,0,0,8,3,0],
    [8,0,6,0,0,2,0,0,5],
    [2,8,0,0,7,0,0,0,0],
    [0,3,0,8,0,1,0,6,0],
    [0,0,0,0,2,0,0,7,8],
    [9,0,0,7,0,0,2,0,4],
    [0,1,8,0,0,4,0,0,0],
    [3,0,0,0,5,9,0,0,0]
  ],
  "arrows": [
    [[3, 6], [3, 7], [3, 8], [4, 8]],
    [[7, 4], [7, 3], [8, 2]]
  ]
}
```

- `hints`: 9x9 (`hints[row][col]`). `0` = empty, `1-9` = given digit.
- `arrows`: list of arrows, each an ordered list of `[row, col]` cells. The **first cell is
  the circle**, the last holds the arrowhead. (Same shape as sinkamino's trails, with
  diagonal steps allowed.)
- The 3x3 boxes are implicit and the board is always 9x9.
- Format rules (hard block, enforced by the API's `semanticChecks` and both editors):
  - an arrow has at least 2 cells (the circle and one more), all on the board;
  - consecutive cells are neighbours, straight or diagonal;
  - a cell belongs to at most one arrow and appears in it once. Two arrows may still
    cross between cells, where two diagonal steps meet at a grid corner.

All three samples have exactly one solution under the rules below, and more than one
without the arrows (4, 2 and at least 25 solutions).

### Sample images

- [arrow-sudoku-board-1.jpg](arrow-sudoku-board-1.jpg): Question 109 (the next question's
  header below).
- [arrow-sudoku-board-2.jpg](arrow-sudoku-board-2.jpg): Question 105 (the facing page's
  edge on the right, the next question's header below).
- [arrow-sudoku-board-3.jpg](arrow-sudoku-board-3.jpg): Question 117 (three arrows, one a
  long straight diagonal; the top border of another board below).
- [arrow-sudoku-rules.jpg](arrow-sudoku-rules.jpg): the magazine's title page. It only says
  to watch the digits on the arrows and refers to page 86 for the actual rule.

Each board's hand-checked canon is `arrow-sudoku-board-{1,2,3}.canon.json`.

## Answer structure description

The fully filled grid: givens plus the player's digits (same shape as sudoku's answer).

### Canonical JSON structure

Solution of sample board 1:

```json
{
  "hints": [
    [1,4,3,9,8,5,6,2,7],
    [5,9,2,6,4,7,8,3,1],
    [8,7,6,3,1,2,4,9,5],
    [2,8,1,5,7,6,9,4,3],
    [4,3,7,8,9,1,5,6,2],
    [6,5,9,4,2,3,1,7,8],
    [9,6,5,7,3,8,2,1,4],
    [7,1,8,2,6,4,3,5,9],
    [3,2,4,1,5,9,7,8,6]
  ]
}
```

The arrows read 9 = 4 + 3 + 2 and 6 = 2 + 4.

## Rules

- Fill every empty cell with a digit from 1 to 9.
- Each row, each column and each 3x3 box contains every digit 1-9 exactly once.
- The digit in each circle is the sum of the digits in the cells its arrow passes through,
  including the arrowhead's cell.
- Digits may repeat along an arrow, as long as the row, column and box rules allow it.
  (The samples don't show a repeat; they are unique without a no-repeat rule.)

### Success finishing criteria

All 81 cells are filled AND no row, column or box repeats a digit AND every circle equals
the sum of its arrow's other cells.

## Puzzle Player

### Interactions

Same as sudoku:

- Click an empty cell to select it (given cells are not selectable). Circles and arrow
  cells are ordinary cells.
- Desktop: a radial menu around the selected cell with 1-9 and erase (X).
- Keyboard: 1-9 to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-9 and clear.
- Hovering a cell highlights its row, column and box, and the whole arrow it is on.
- Pencil-mark notes as in sudoku (note mode toggle, `n` key).
- Errors: On (live validation) marks in red: repeated digits in a row, column or box; and
  an arrow the filled cells already break. With the circle filled, that is a sum over the
  circle, or a complete arrow that misses it. With the circle empty, it is a sum over 9.
  The arrow's line and circle and its filled digits turn red.
- Hint button, as sudoku: highlights the next cell whose digit can be worked out (never
  the digit); asks the player to fix conflicts first.
- On-track check, as sudoku, against the stored solution.

### Appearance

- The 9x9 sudoku board look: thin solid grid lines, thick 3x3 box lines and perimeter, white
  cells. Givens bold black, player digits grey.
- Arrows as printed, in a mid grey (`#999`) from the shared neutrals so board themes recolor them:
  a circle outline (~84% of a cell wide), a thin line from the circle's edge through the
  cell centres, and a filled notched arrowhead whose tip lies past the last cell's centre.
- Layering: highlights, arrows, grid lines, digits. Digits get a thin paper-colored outline
  so they stay readable on a line.
- An arrow is a printed clue, not the player's path, so it doesn't take the line cosmetic.
- Implementation: `ArrowSudokuBoard.tsx` is `SudokuBoard` with an arrow overlay and the sum
  checks from `arrowSudokuRules.ts`; the hint asks the solver for type 72.

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`, as sudoku.

## Solver

`player/solver/src/plugins/arrow-sudoku/` (type 72): gate, stored solution and hints, as the
other sudoku variants. The sudoku-family ladder over the standard 9x9 geometry plus the
arrows as **sum constraints** whose total is the circle's digit. An arrow is a framed-sudoku
cage without a fixed sum (`withArrows` in `sudoku/units.ts`), not a rung of its own: the
candidates, and the contradiction rung, keep only digits that appear in some combination
where the arrow's cells add up to the circle, with cells that share a row, column or box
distinct. `solution_repr` is
`{ hints }` (the samples' are `arrow-sudoku-board-{1,2,3}.solution.json`). All three samples must prove unique and play from empty to solved by hints
alone. Android's `ArrowSudokuHinter` replays the TS sequence (parity fixture
`arrow_sudoku_hints.txt`).

## Puzzle Editor

### Interactions

- The player board look, every cell editable. Board is always 9x9.
- Mode chips: **Digits** and **Arrows**.
  - *Digits*: click a cell to select it, then type 1-9 to set a given, Backspace/0 to clear.
  - *Arrows*: press on the circle's cell and drag through neighbouring cells (diagonals
    included) to the arrowhead's cell; release to add the arrow. Dragging back over the
    previous cell undoes the last step. Clicking a cell on an arrow deletes that arrow. To
    make diagonals easy to hit, a step is taken only near a cell's centre, not when the
    pointer clips a corner.
- Format problems (see the format rules above) are listed above the board, their cells
  marked red, and block saving.
- Misread warnings (overridable): givens that repeat in a row, column or box; an arrow whose
  smallest possible sum is over 9 or that its givens already break; no arrows; no givens.
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON textarea.

## Puzzle Parser

- Solid grid lines: `grid_utils.rectify_board` (flattened as every parser), then the 10x10
  lines; the board must be 9x9. The page shows parts of other boards, so the finder must
  take the one complete board. Straight arrow runs lie half a cell off the grid lines and
  don't disturb the flattening trace on the samples (sinkamino's long trails once did).
- **Circles** (read first): a thin ring ~84% of a cell wide, centred in its cell
  (`ring_probe`).
- **Arrow lines**: followed from each circle, one cell at a time, testing for ink toward each
  of the 8 neighbours. The middle of a step, where it crosses the grid lines (a diagonal one
  at their corner), is not sampled.
- **Arrowhead**: ink to both sides of the line around the last cell's centre ends the trace;
  a bend has it on one side only. A line that branches, or never reaches a head, is dropped
  and drawn by the admin in review.
- **Givens**: `cell_ocr.read_grid_clues` with `allow_multi_digits=False`, `max_value=9`, no
  zero. Rings, lines and arrowheads must not read as digits (a ring looks like a 0, a
  straight run like a 1), so the arrows found are erased first (`erase_arrows`): along a
  line only ink thinner than a digit's stroke goes, and a cell on an arrow with nothing
  digit-sized left is blanked. No sample has a given on an arrow; the tests paste digits
  onto rings and lines instead. A given under an arrowhead is covered by it and left to the
  review. Type 72 goes in `_OCR_TYPES` and in the single-digit list in CLAUDE.md.
- No walls to read: the 3x3 boxes are fixed.
- All three samples pinned in `parsers/tests/test_arrow_sudoku_parser.py` against their
  canons (givens and arrows exactly), at full size, at the Android upload size (2000px
  long side) and smaller, and slightly tilted.

## Android

- **Player**: `ArrowSudokuEngine` (type 72) reuses `SudokuEngine`'s answer, progress, restore
  and notes (same `hints` keys) and adds the arrow sums for completion and live validation.
  `ArrowSudokuBoard` draws the sudoku board with the arrows on `ZoomableBoard`; digit bar,
  notes and Hint as sudoku (`ArrowSudokuHinter`).
- **Admin authoring**: authoring type `ARROW_SUDOKU` (`ArrowSudokuAuthoring`). A parsed photo
  becomes a draft reviewed in `ArrowSudokuEditor` on the player board, with mode chips
  *Digits* (tap a cell, pick from the digit bar) and *Arrows* (drag from the circle to the
  arrowhead to add; tap an arrow to delete it). Format problems are marked on the board and
  block creating; warnings as the web editor. Mini board: arrows and givens, tinted red on
  problems.
- Not a picture puzzle: no thumbnail or preview.

# Misc

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. In the canon, `hints[row][col]` is row-major and arrow
cells are `[row, col]` pairs.
