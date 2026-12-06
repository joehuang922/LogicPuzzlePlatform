# Chain Sudoku

**Puzzle Type ID:** 53

Japanese name: 数鎖数独.

## Question structure description

An N x N grid of separate squares (6x6 in every sample; N from 4 to 9 allowed) with no
boxes. Some cells hold a given digit (1-N). Neighbouring squares, including diagonal
neighbours, may be joined by a **link**, printed in one of three styles:

- **black**: a solid black bar;
- **grey**: a bar outlined in black, filled grey;
- **white**: a bar outlined in black, filled white (hollow).

The links of one style that touch each other form a **chain**: a connected group of
cells. Every cell belongs to exactly one chain, and every chain has exactly N cells, so
the chains replace sudoku's boxes. The styles only tell chains apart where they meet:
two links of different styles crossing in the corner between four squares, or running
side by side, belong to different chains. Several separate chains can share a style
(sample 1 has four black chains and two grey ones).

In print the cells are outlined squares with gaps between them (the unequal sudoku
layout); a link sits in the gap between its two squares. A diagonal link runs through
the corner gap between four squares, often crossing the other diagonal there. In a
crossing, the outlined (grey or white) link is drawn over the black one.

### Canonical JSON structure

Sample board 1 (Question 29):

```json
{
  "hints": [
    [0,0,0,3,6,0],
    [4,0,3,0,0,1],
    [0,1,0,0,0,2],
    [2,0,0,0,5,0],
    [0,3,0,0,0,0],
    [0,0,0,4,1,0]
  ],
  "links": {
    "h": [
      [0,0,0,0,0],
      [0,1,0,0,0],
      [0,0,0,0,0],
      [1,0,0,1,0],
      [0,0,0,0,0],
      [1,1,1,0,1]
    ],
    "v": [
      [0,0,0,0,0,0],
      [0,0,0,0,0,0],
      [1,0,0,1,0,1],
      [0,0,0,0,0,1],
      [1,0,1,0,1,1]
    ],
    "dr": [
      [1,0,2,1,2],
      [2,0,0,2,0],
      [0,2,0,0,0],
      [0,0,2,0,0],
      [0,0,0,0,0]
    ],
    "dl": [
      [2,0,0,2,1],
      [1,0,2,1,0],
      [0,0,0,0,0],
      [0,2,0,0,0],
      [0,0,0,0,0]
    ]
  }
}
```

- `hints`: N x N (`hints[row][col]`). `0` = empty, `1-N` = given digit. N is the side
  of `hints`.
- `links`: one grid per direction; each value is the link's style: `0` = none,
  `1` = black, `2` = grey, `3` = white.
  - `h`: N rows x N-1 — link between `(r, c)` and `(r, c+1)`.
  - `v`: N-1 rows x N — link between `(r, c)` and `(r+1, c)`.
  - `dr`: N-1 x N-1 — the `\` diagonal of the corner below-right of `(r, c)`: link
    between `(r, c)` and `(r+1, c+1)`.
  - `dl`: N-1 x N-1 — the `/` diagonal of the same corner: link between `(r, c+1)` and
    `(r+1, c)`.
- Chains: the connected components of links of one style. Not stored; derived.
- Format rules (hard block, enforced by the API's `semanticChecks` and both editors):
  1. no cell has links of two different styles (it would sit in two chains);
  2. every cell has at least one link (no cell outside every chain);
  3. every chain has exactly N cells.

This sample has exactly one solution (checked by brute force). All four samples are
pinned as `chain-sudoku-board-{1,2,3,4}.canon.json`; each proves unique in the solver and
plays from empty to solved by hints alone.

### Sample images

- [chain-sudoku-board-1.jpg](chain-sudoku-board-1.jpg) — Question 29 (black and grey
  links; the next question's header and a finger at the bottom).
- [chain-sudoku-board-2.jpg](chain-sudoku-board-2.jpg) — Question 30 (black and grey;
  page text above).
- [chain-sudoku-board-3.jpg](chain-sudoku-board-3.jpg) — Question 33 (black and grey;
  the next question's header at the bottom, the next page's edge on the right).
- [chain-sudoku-board-4.jpg](chain-sudoku-board-4.jpg) — Question 38 (all three styles:
  white links cross black ones; the previous board's last row at the top, page text
  below; photo of a curved page).

## Answer structure description

The fully filled grid: givens plus the player's digits (same shape as sudoku's answer).

### Canonical JSON structure

```json
{
  "hints": [
    [1,5,2,3,6,4],
    [4,6,3,5,2,1],
    [5,1,4,6,3,2],
    [2,4,6,1,5,3],
    [6,3,1,2,4,5],
    [3,2,5,4,1,6]
  ]
}
```

- `hints`: N x N with every cell 1-N.

## Rules

- Fill every empty cell with a digit from 1 to N (1-6 on the 6x6).
- Each row and each column contains every digit 1-N exactly once.
- Each chain (the N cells joined by links of one style) contains every digit 1-N
  exactly once.

### Success finishing criteria

All N x N cells are filled AND no row, column or chain repeats a digit.

## Puzzle Player

### Interactions

Same as sudoku / unequal sudoku:

- Click an empty cell to select it (given cells are not selectable).
- Desktop: a radial menu around the selected cell with 1-N and erase (X).
- Keyboard: 1-N to enter, Backspace/Delete to clear, Escape to deselect.
- Mobile: a digit bar at the bottom with 1-N and clear.
- Hovering a cell highlights its row, column and chain peers.
- Conflicts (duplicate digits in a row, column or chain) are shown in red with live
  validation on.
- Pencil-mark notes as in sudoku (note mode toggle, `n` key).
- Hint button, as sudoku: highlights the next cell whose digit can be worked out (never
  the digit); asks the player to fix conflicts first.

### Appearance

- The print layout, on the unequal sudoku gap grid (`gapGrid.tsx`): white outlined
  squares on a light backing plate, links in the gaps.
- Links: black = a solid dark bar; grey = a bar outlined dark and filled mid grey;
  white = a bar outlined dark and filled white. Bars are about a third of the gap
  wide. Drawn black first, then grey, then white, so an outlined link crosses over a
  black one as in print.
- Givens bold black, player digits grey (as sudoku).

### Progress calculation

`(cells assigned by the player / total empty cells) * 100`. Only cells with hint = 0
count; a cell counts once it holds any digit 1-N.

## Solver

`player/solver/src/plugins/chain-sudoku/` (type 53): gate, stored solution and hints.
The sudoku-family ladder and the shared `UnitModel` run over a boxless N x N geometry
whose extra units are the chains (unit kind `box`, so locked candidates work between
chains and lines; labelled "chain 1..N" in reading order of their first cell).
`solution_repr` is `{ hints }`, as sudoku. The chains (`sudokuChains`) and the format
rules (`chainSudokuFormatProblems`) live in the plugin and are shared by the web editor
and the API's `semanticChecks[53]`; Android's `ChainSudokuAuthoring` ports them.
`ChainSudokuHinter` replays the TS sequence on all four samples
(`ChainSudokuHinterTest`, fixture `chain_sudoku_hints.txt`).

## Puzzle Editor

### Interactions

- The player board look, every cell editable.
- Size selector (4x4 to 9x9, default 6x6); changing it keeps the top-left givens and
  links.
- Click a cell to select it, then type 1-N to set a given, or Backspace/0 to clear.
- Click a gap to cycle its link: none → black → grey → white → none. A side gap holds
  one link; a corner gap holds two diagonals, and the click goes to the diagonal it is
  nearer.
- Format problems (the three rules above), listed above the board and marked on it
  (cells with two styles or no link outlined red; a chain of the wrong size shows its
  size on its cells), block saving. Links may be edited freely while invalid.
- Givens that repeat a digit in a row, column or chain are marked red (a likely
  misread; a warning, not a block).
- The JSON is the source of truth; when it doesn't parse, the editor shows a JSON
  textarea to fix it.

## Puzzle Parser

- No grid lines: the board is a lattice of separate squares, found by the unequal
  sudoku square-lattice detector (`unequal_sudoku/grid_detector.py`, N from the
  lattice), shared rather than copied. No warp; every square and gap is read where it
  is.
- Givens: `cell_ocr.crop_cell` per square and `read_cells` with
  `allow_multi_digits=False`, `max_value=N`, no zero.
- Links: the style of the ink in each gap, read geometrically (no OCR / Gemini). Each
  slot is a segment: between two squares' facing edges through their centres (`h`,
  `v`), or between their facing corners (`dr`, `dl`). Across the segment the parser
  takes a darkness profile (median along it), normalised between the board's ink and
  paper levels. No dark run is `0`; otherwise the middle third of the bar, measured against
  the gap's own background, is black (>= 0.6; the samples read 0.8-1.0), grey (> 0.09;
  0.17-0.43) or white (about 0).
- Hazards: a crossing diagonal runs through the other's band (a diagonal is sampled
  on 10-33% and 67-90% of its length, away from the crossing); neighbouring boards'
  squares at the page edges; page curl (sample 4).
- Validates: N x N hints 0-N, link grids of the right shapes with values 0-3. A misread
  link shows as a format problem in the editor.
- All four samples' links pinned in `parsers/tests/test_chain_sudoku_parser.py` at full
  size, 1080px wide and the Android upload size (2000px long side). Givens need EasyOCR
  and are not pinned there (as unequal sudoku); the canons' givens are hand-checked.

## Android

- **Player**: `ChainSudokuEngine` (type 53) reuses `SudokuEngine`'s answer, progress,
  restore and notes (same `hints` keys), with the chains as units for conflicts and
  completion. `ChainSudokuBoard` draws the print layout on `ZoomableBoard` (as the
  unequal sudoku board, with links instead of signs); digit bar 1-N, notes and Hint
  (`ChainSudokuHinter`, replaying the TS ladder).
- **Admin authoring**: authoring type `CHAIN_SUDOKU` (`ChainSudokuAuthoring`). A parsed
  photo becomes a draft reviewed in `ChainSudokuEditor` on the player board: tap a
  cell and pick a digit; tap a gap to cycle its link (a corner gap: the nearer
  diagonal). Format problems as the web editor (block creating); overridable warnings:
  repeated givens, no givens. Mini board: squares, links and givens, framed red on
  problems.

# Misc

## Coordinate convention

Player-entered values are keyed as `"col,row"` strings (x,y order), like sudoku. For
example, column 3, row 5 is `"3,5"`. This applies to `userValues`,
`initialUserValues` and `onValuesChange`. Link grids are indexed `[row][col]` as above.
