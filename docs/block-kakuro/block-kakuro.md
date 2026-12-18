# Block Kakuro (ブロックカックロ; printed as ブロック足し算クロス)

**Puzzle Type ID:** 62

## Question structure description

A Kakuro grid (see [kakuro](../kakuro/kakuro.md)): every cell is a clue cell or an empty cell, and clue cells carry a right-clue and/or a down-clue. On top of that, some rectangles of empty cells are outlined with thick lines: these are **blocks**. Each block shows a small number in the bottom-right corner of its bottom-right cell: the sum of the digits in the block.

Blocks are rectangles of 1-9 cells (1×k strips, 2×2, 2×3, 3×3, ...). They may cross several runs, and **two blocks may overlap**: a cell in the overlap belongs to both. Where blocks overlap, the printed outlines form a small inner box with no number.

### Canonical JSON structure

```json
{
  "cells": [
    [{"type": "clue"}, {"type": "clue", "down": 17}, {"type": "clue", "down": 26}, {"type": "clue"}, {"type": "clue"}],
    [{"type": "clue", "right": 16}, {"type": "empty"}, {"type": "empty"}, {"type": "clue", "down": 16}, {"type": "clue", "down": 13}],
    [{"type": "clue", "right": 29}, {"type": "empty"}, {"type": "empty"}, {"type": "empty"}, {"type": "empty"}],
    [{"type": "clue"}, {"type": "clue", "right": 21}, {"type": "empty"}, {"type": "empty"}, {"type": "empty"}],
    [{"type": "clue"}, {"type": "clue", "right": 6}, {"type": "empty"}, {"type": "empty"}, {"type": "empty"}]
  ],
  "blocks": [
    {"top": 2, "left": 2, "rows": 2, "cols": 2, "sum": 30},
    {"top": 3, "left": 3, "rows": 2, "cols": 2, "sum": 17}
  ]
}
```

(The magazine's worked example: answer rows `9 7 / 8 9 7 5 / 8 6 7 / 2 3 1`.)

- `cells`: exactly as in kakuro. Clue cell `{"type": "clue", "right": <int|null>, "down": <int|null>}` (either may be absent); empty cell `{"type": "empty"}`.
- `blocks`: list of rectangles, each `{top, left, rows, cols, sum}`: top-left cell `(top, left)` (row, col, zero-based), size `rows × cols`, and `sum` (the digit total). The printed number sits in cell `(top + rows - 1, left + cols - 1)`.

### Sample images

- [block-kakuro-rules.jpg](block-kakuro-rules.jpg): the magazine's rule page and worked example
- [block-kakuro-q122.jpg](block-kakuro-q122.jpg): 10×10, four strip blocks
- [block-kakuro-q124.jpg](block-kakuro-q124.jpg): 10×10, four strip blocks
- [block-kakuro-q128.jpg](block-kakuro-q128.jpg): 15×20, many overlapping blocks, blue print; part of Q129 below it
- [block-kakuro-q130.jpg](block-kakuro-q130.jpg): 28×24, blue print; also has the prize-answer boxes (see Parser)

## Answer structure description

Same as kakuro: a rows × cols grid of digits.

### Canonical JSON structure

```json
{
  "values": [
    [0, 0, 0, 0, 0],
    [0, 9, 7, 0, 0],
    [0, 8, 9, 7, 5],
    [0, 0, 8, 6, 7],
    [0, 0, 2, 3, 1]
  ]
}
```

- `values[row][col]`: `0` for clue cells, `1`-`9` for empty cells.

## Rules

1. Each empty cell gets a digit from 1 to 9.
2. Each run (the empty cells to the right of, or below, a clue) adds up to its clue, with no digit repeated in the run (the kakuro rules).
3. The digits in each block add up to the block's number.
4. The digits in a block are all different.
5. A cell where blocks overlap counts in each of them.

### Success finishing criteria

Every empty cell has a digit, every run and every block adds up to its number, and no run or block repeats a digit.

## Puzzle Player

### Interactions

Exactly as kakuro (same board, numpad and keyboard):

- Click an empty cell to select it; a 1-9 numpad appears. Tap a digit to place it, tap it again (or clear) to erase. Keyboard 1-9 / Backspace / Escape also work.
- Clue cells are display only.
- Blocks are drawn as in the book: a thick outline around each rectangle (overlapping outlines both drawn), the sum small in the bottom-right corner of the block's bottom-right cell, under any digit the player enters there.
- With Errors on: as kakuro for runs; a block's sum turns red when the block repeats a digit, or is full and adds up wrong.

### Progress calculation

`(empty cells with a digit / empty cells) * 100`, as kakuro.

## Puzzle Editor

### Interactions

- **Cells** (as kakuro): click a cell to toggle empty ↔ clue; a clue cell gets right/down number fields.
- **Blocks:** press on one cell and drag to another to add the block they span, then type its sum in the field that appears. Click a block's sum cell (its bottom-right cell) to select the block: edit its sum or delete it. (Two blocks can't share a sum cell: a format problem, below.)
- Rows/Cols controls resize the grid, dropping blocks that no longer fit.
- The JSON textarea is the source of truth, synced both ways.
- **Format problems** (listed, marked on the board, block saving; the API's `semanticChecks` enforces the same): a block off the grid, a block over a clue cell, a block of more than 9 cells, two blocks with the same bottom-right cell (their numbers would collide), a block sum impossible for its size (below 1+2+…+n or above 9+8+…), a missing block sum.
- **Misread warnings** (overridable): no blocks at all.

## Puzzle Parser

Shares the kakuro parser's board and clue reading, triangle style (`docs/kakuro`, `parsers/src/puzzle_parsers/kakuro/parser.py`), then reads blocks:

- **Board and clues:** `rectify_board` → `find_grid_lines`; clue cells and the right/down numbers as kakuro (Gemini `DualIntegerTarget`, so the type joins `_OCR_TYPES`). The blue print of Q128 and Q130 reads as the triangle style. These photos are grey newsprint: at the first threshold offset the paper grain bridged into fake lines, and the flatten trace bent Q128's middle columns by a third of a cell. `flatten.py` now retraces at the next offset when a trace saw under 85% of its line points directly (shared by every parser; the only other sample it changes is a double choco photo at upload size).
- **Thick lines:** `grid_utils.classify_border_thickness(warped_gray, grid, outside=clue cells)`. A clue cell holds no block: its edges are left unmeasured (a black triangle's edge reads as a wide line and skews the thick/thin split), and a block outline may end against one, as at the board border.
- **Block sums:** an empty cell holding a number in its bottom-right corner is a block's bottom-right cell. Read the corner crop with EasyOCR (`cell_ocr.read_cells`, multi-digit, 1-45). Cells inside a block are white, so a crop needs no inversion.
- **Rectangles:** for each sum cell, try every top-left corner giving a block of at most 9 empty cells whose size can make the sum (n(n+1)/2 to n(19-n)/2). A side is thick, thin, or unknown (it runs along a clue cell or the board border). Reject a candidate with any thin side; keep the one with the most thick sides, then the smallest. This handles overlaps, whose outlines cross inside other blocks.
- **Ignored:** thick boxes with no sum (the inner box of an overlap), and one-cell boxes: a block of one cell would be a given digit, which the puzzle never prints. Q130's prize-answer box (□, the magazine's competition answer) reads as one with a stray 3.
- **Accuracy bar:** grid, clue cells and blocks right; a misread number or two is the admin editor's job. All four samples parse to the same canon at full and Android size, and each has exactly one solution (`docs/block-kakuro/*.canon.json`, pinned in `parsers/tests/test_block_kakuro_parser.py`).

# Misc

## Coordinate convention

As kakuro: player values keyed `"col,row"` (zero-based, column first), 1-9; the answer's `values[row][col]` is row-major. Blocks use `top` (row) / `left` (col), zero-based.

## Android port

- **Player:** `KakuroEngine` reads a canon's optional `blocks` and checks them with the runs (`BlockKakuroRules`, a port of `blockKakuroRules.ts`); `BlockKakuroEngine` delegates to it under type 62. `KakuroBoard` draws the outlines and sums (red with Errors on), as on web. Same `userValues` keys as web.
- **Admin authoring:** `KakuroDraft` carries the blocks; `BlockKakuroAuthoring` adds the canon round-trip, block edits and format problems. `BlockKakuroEditor` has two mode chips: **Cells** (the kakuro cell editor, blocks shown) and **Blocks** (drag a rectangle to add a block and type its sum; tap a sum cell to edit the sum or delete the block). Format problems block saving, as on web.
- Not a picture puzzle: no thumbnail.
