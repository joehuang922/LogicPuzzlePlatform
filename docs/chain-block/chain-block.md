# Chain Block (チェンブロ)

**Puzzle Type ID:** 51

## Question structure description

A rectangular grid of thin solid lines with a solid outer border, no rooms. Some cells are
printed **black** and hold a white clue: a positive number or a question mark `?`. Every
other cell is white and empty.

### Canonical JSON structure

Puzzle 3 ([board-chain-block-3.jpg](board-chain-block-3.jpg)):

```json
{
  "cells": [
    [2, 0, 0, 0, 0, 0, 2, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [3, 0, 0, 4, 0, 0, 2, 0, 0, 4],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [4, 0, 0, 0, 0, 0, 3, 0, 0, 0],
    [0, 0, 0, -1, 0, 0, 0, 0, 0, 2],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [-1, 0, 0, 4, 0, 0, 2, 0, 0, 3],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 4, 0, 0, 0, 0, 0, 4]
  ]
}
```

- `cells`: `height x width` integers. `0` = empty white cell, `n > 0` = a black clue cell
  with number `n`, `-1` = a black clue cell with `?`. Clue cells are always shaded.

### Sample images

- [board-chain-block-1.jpg](board-chain-block-1.jpg): puzzle 1 (10x10), with puzzle 2's left
  edge cut off on the right.
- [board-chain-block-2.jpg](board-chain-block-2.jpg): puzzle 2 (10x10), puzzle 1's right
  columns and puzzle 3's left column on either side.
- [board-chain-block-3.jpg](board-chain-block-3.jpg): puzzle 3 (10x10), puzzle 2's right
  columns on the left and the example's answer in the top corner.
- [rule.jpg](rule.jpg): the rule text, with the bottom of the previous puzzle above it.

Every board is pinned as `<sample>.canon.json`. Under the rules below each has exactly one
solution (`<sample>.solution.json`), proved with CP-SAT over cells with no cap on a `?`
block's size: each shaded cell belongs to exactly one clue's block, a block reaches its
clue through a parent tree, sizes and the corner rule are exact, and the chain rule is
added lazily as cuts on the exact cells of any congruent pair found in one chain.

## Answer structure description

The shared per-cell state grid (Nurikabe, Corner Chain, Tetro Chain K).

### Canonical JSON structure

Answer to puzzle 3:

```json
{
  "states": [
    [1, 1, 0, 1, 0, 0, 1, 1, 0, 1],
    [0, 0, 1, 1, 0, 0, 0, 0, 1, 1],
    [1, 1, 0, 1, 0, 1, 1, 0, 0, 1],
    [0, 1, 0, 0, 0, 0, 0, 1, 0, 0],
    [1, 0, 1, 1, 1, 0, 1, 1, 0, 1],
    [1, 1, 0, 1, 1, 0, 0, 0, 0, 1],
    [0, 1, 0, 0, 0, 0, 1, 0, 1, 0],
    [1, 0, 0, 1, 1, 0, 1, 0, 1, 1],
    [0, 0, 1, 0, 1, 1, 0, 0, 0, 0],
    [0, 1, 1, 1, 0, 0, 1, 1, 1, 1]
  ]
}
```

- `states`: `height x width`. `0` = unset, `1` = shaded, `2` = dot (marked unshaded).
  Clue cells are always written as `1` (they are shaded). Only `1` counts for the rules.

## Rules

1. Shade some cells. Clue cells are shaded.
2. **Blocks:** a group of orthogonally connected shaded cells is a *block*. A number gives
   the size of the block it is in; with `?` the size is unknown.
3. **One clue per block:** every block contains exactly one clue (a number or `?`).
4. **Chains:** two or more blocks touching at corners form a *chain* (blocks linked through
   shared corners, transitively). Every block belongs to a chain: no block is left alone
   without touching another at a corner. There may be several chains.
5. **No twins in a chain:** within one chain, no two blocks have the same size and shape;
   rotations and reflections count as the same shape.

### Success finishing criteria

Every block holds exactly one clue and, for a number, has that many cells; every block
touches another block at a corner; and no two blocks of one chain are congruent.

## Puzzle Player

### Interactions

- As Nurikabe / Tetro Chain K: **left-click** a non-clue cell cycles unset → shaded → dot →
  unset, **right-click** backwards. No drag. Clue cells take no input.
- Clue cells: pure black with the white number or `?`, as printed. Player-shaded cells: dark
  gray `#555` (no rooms, so not `ROOM_SHADE`), so the given and the placed cells stay apart.
  Dots: a small centred dot.
- **Errors: On** (`liveValidate`), each outlined red:
  - a block holding two or more clues;
  - a numbered block bigger than its number, or a *closed* one (every orthogonal neighbour
    dotted or off the board) smaller than it;
  - a closed block with no clue;
  - a closed block whose every diagonal neighbour is dotted or off the board (it can never
    join a chain);
  - two closed blocks of the same shape in one chain (linked through corners by shaded
    cells).
- Rules live in `chainBlockRules.ts` with `chainBlockRules.test.ts` (blocks, chains,
  shape canonicalisation, completion, errors); the Android engine ports the same functions.

### Progress calculation

`(non-clue cells shaded or dotted / non-clue cells) * 100`.

## Puzzle Editor

### Interactions

Corner Chain's clue editor:

- Click a cell to set its clue: type a positive number, `?`, or leave it empty / `0` to
  clear it.
- Rows / Cols inputs resize the grid (clues that still fit are kept).
- Clue cells show black with a white label, as in the player.

### Format problems (hard block, also in the API's `semanticChecks`)

- A ragged grid (rows of different lengths), or a value below `-1`. (The schema already
  limits values to integers `>= -1`.)

### Misread warnings (overridable)

- No clues.
- Two clues orthogonally adjacent (they would share a block).
- A number bigger than the board.

## Puzzle Parser

`parsers/src/puzzle_parsers/chain_block/`.

- **Board and grid:** `rectify_board` (which flattens) → `find_grid_lines` (solid lines).
  Each photo shows one whole board plus cut-off columns of its neighbours; the border
  finder must take the full board.
- **Clue cells:** a cell is a clue when its crop is mostly dark (clue cells are solid black;
  empty cells white). Only those cells are read.
- **Clue OCR:** EasyOCR through `cell_ocr.read_cells` on each clue cell's crop (from
  `crop_cell`), inverted to dark-on-light first; `allow_multi_digits=True`,
  `allow_question=True`. No Gemini. The type id is in `_OCR_TYPES`.
- **`?` clues:** EasyOCR reads the Nikoli `?` as `2`, even with `?` in its allowlist. So
  the new shared `allow_question` option makes `EasyOcrBackend` tell a `?` by its shape
  first (`recognition._is_question_mark`): one tall hook and a small round dot under it,
  centred within the hook's width. No digit has a separate mark below it. It reads as
  `cell_ocr.QUESTION_MARK` (`-2`), which the parser stores as `-1`. A black cell that reads
  nothing also falls back to `?`: every black cell is a clue.
- **Crop margin:** the `?`'s dot sits lower than a digit's foot. The shared 15% top and
  bottom trim cut it, and the clipped dot was then dropped as a grid-line nick. Chain Block
  crops its clue cells with `margin=(0.06, CELL_MARGIN_X)`.
- All three photos read exactly the pinned canons at full size and 2000px
  (`tests/test_chain_block_parser.py`: grid size and clue cells always; every clue with
  EasyOCR installed; the `?` shape test on every clue cell).

## Android port

- **Player:** `ChainBlockEngine` (`ShadeMarkEngine`, key `"col,row"`, the shared tap cycle
  through `vm::tapShadeCell`; `shadeGroup` returns nothing for a clue cell) and
  `ChainBlockBoard` on `ZoomableBoard`: black clue cells with white labels, `#555` shading,
  dots, `liveValidate` from the ported rules.
- **Admin review editor** (`ChainBlockAuthoring`, `ChainBlockEditor`), modelled on the
  Nurikabe clue editor: tap a cell to select it, then type its clue (a number, blank for
  none) or press a `?` button; delete the selected cell's row or column, and add rows or
  columns at any edge (`GridEdgeControls`); problems list.
  `ChainBlockMiniBoard` for the batch tile.
- Not a picture puzzle.

## Solver

`player/solver/src/plugins/chain-block` proves uniqueness at create/edit (the auto-solve
gate) and stores the shading for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per cell and clue: the cell is in that clue's block.
- That a block is in one piece, and that a chain has no twins, is enforced lazily: a clause
  is added when an answer breaks it.
- As of 2026-12-28 the 3 production boards are all unique and settle in under 0.2 s.

# Misc

## Coordinate convention

- Cells `cells[row][col]`, zero-based.
- Player values: `"col,row"` → `1` shaded / `2` dot, unset omitted; clue cells never stored.
  Answer `{ states }` with clue cells written as `1`.
