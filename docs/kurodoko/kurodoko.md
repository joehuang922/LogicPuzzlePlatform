# Kurodoko (黒どこ)

**Puzzle Type ID:** 73

## Question structure description

A rectangular grid of thin solid lines with a thick outer border and no rooms. Some cells
hold a circled positive number; every other cell is empty. Numbers can have two digits
(`10`, `11` and `19` are visible on the partly shown puzzle 7).

### Canonical JSON structure

Puzzle 1 ([board-kurodoko-1.jpg](board-kurodoko-1.jpg)):

```json
{
  "cells": [
    [2, 0, 2, 5, 0, 0, 4, 0, 0],
    [0, 0, 0, 0, 0, 9, 0, 0, 7],
    [0, 0, 0, 0, 0, 0, 0, 0, 3],
    [0, 0, 0, 0, 0, 0, 6, 0, 0],
    [2, 0, 0, 0, 4, 0, 0, 0, 3],
    [0, 0, 4, 0, 0, 0, 0, 0, 0],
    [3, 0, 0, 0, 0, 0, 0, 0, 0],
    [2, 0, 0, 4, 0, 0, 0, 0, 0],
    [0, 0, 3, 0, 0, 6, 3, 0, 3]
  ]
}
```

- `cells`: `height x width` integers. `0` = empty cell, `n > 0` = a clue.

### Sample images

- [board-kurodoko-1.jpg](board-kurodoko-1.jpg): puzzle 1 (9x9), with the top of puzzle 2
  below it.
- [board-kurodoko-3.jpg](board-kurodoko-3.jpg): puzzle 3 (9x9), with the top of puzzle 4
  below and the left edge of puzzle 8 on the right.
- [board-kurodoko-6.jpg](board-kurodoko-6.jpg): puzzle 6 (17x17), with the top of puzzle 7
  below.
- [rules.jpg](rules.jpg): the rule text, with the top of puzzle 6. No whole board.

Transcribed by hand and solved with CP-SAT under the rules below, puzzles 1, 3 and 6 each
have exactly one answer.

## Answer structure description

The shared per-cell state grid (Nurikabe, Hitori, Chain Block).

### Canonical JSON structure

Answer to puzzle 1:

```json
{
  "states": [
    [0, 1, 0, 0, 1, 0, 0, 0, 1],
    [0, 0, 1, 0, 0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 1, 0, 0],
    [0, 0, 1, 0, 0, 0, 0, 0, 1],
    [0, 1, 0, 1, 0, 1, 0, 0, 0],
    [1, 0, 0, 0, 1, 0, 1, 0, 1],
    [0, 0, 1, 0, 0, 0, 0, 0, 0],
    [0, 1, 0, 0, 1, 0, 1, 0, 0],
    [1, 0, 0, 1, 0, 0, 0, 1, 0]
  ]
}
```

- `states`: `height x width`. `0` = unset, `1` = shaded, `2` = dot (marked unshaded). Only
  `1` counts for the rules.

## Rules

1. Shade some cells.
2. A number is how many unshaded cells can be seen from it: go straight up, down, left and
   right until the next shaded cell or the edge of the board, and count the cells passed in
   all four directions plus the number's own cell, once.
3. Cells with a number are never shaded. They don't block the view.
4. Shaded cells may not touch each other orthogonally. Touching at a corner is fine.
5. Shaded cells may not split the board: the unshaded cells form one orthogonally connected
   area.

### Success finishing criteria

Every number sees exactly that many cells, no two shaded cells are orthogonally adjacent,
and the unshaded cells (unset or dotted) are one connected area. Dots are never required.

## Puzzle Player

### Interactions

- As Nurikabe / Chain Block: **left-click** a cell without a number cycles unset → shaded →
  dot → unset, **right-click** backwards. No drag. Clue cells take no input.
- **Appearance:** white cells, thin solid grid lines, thicker outer border. Clues are bold
  numbers in a thin circle that nearly fills the cell, as printed; two digits get a smaller
  font. Shaded cells are dark `#333` (no rooms, so not `ROOM_SHADE`). A dot is small, gray
  and centred.
- **Errors: On** (`liveValidate`), outlined red:
  - two shaded cells side by side (both cells);
  - a clue that can no longer reach its number: it sees too few cells even if every
    undecided cell in view stays unshaded;
  - a clue already past its number: counting only the dotted and clue cells next to it in an
    unbroken line, it sees too many;
  - unshaded cells cut off from the rest: every separate area but the largest.
- Rules live in `kurodokoRules.ts` with `kurodokoRules.test.ts`; the Android engine ports
  the same functions.

### Progress calculation

`(cells without a number that are shaded or dotted / cells without a number) * 100`, as
Nurikabe and Chain Block. Solving without dots completes the puzzle below 100%.

## Puzzle Editor

### Interactions

Chain Block's clue editor:

- Click a cell and type its number; empty or `0` clears it.
- `+` / `−` buttons add or remove the bottom row and the right column.
- Clues show circled, as in the player.

### Format problems (hard block, also in the API's `semanticChecks`)

- A ragged grid (rows of different lengths). The schema already limits values to integers
  `>= 0`.

### Misread warnings (overridable)

- No clues.
- A `1`: a clue counts its own cell, and a `1` would need shaded cells on every side, which
  cuts it off from the rest.
- A number bigger than `height + width - 1`, the most a cell can see.

## Puzzle Parser

`parsers/src/puzzle_parsers/kurodoko/`.

- **Board and grid:** `rectify_board` (which flattens) → solid grid lines. Every photo also
  shows cut-off neighbouring boards; the border finder must take the whole one.
- **Clue OCR:** EasyOCR through `cell_ocr`, `allow_multi_digits=True`. No Gemini: every
  number is circled the same way, so the circle carries no information.
- **Circles:** the circle nearly fills the cell, so the default crop keeps arcs of it, which
  read as an extra `6` on small images. Kurodoko crops with a margin of 0.15 on all sides. On
  the samples 0.12-0.18 reads everything; from 0.2 up the edges of a `19` are cut.
- **Tests:** the three boards are pinned as `<sample>.canon.json` and read exactly at full
  size, 2000px and 1200px (`tests/test_kurodoko_parser.py`). None of them has a two-digit
  clue, so `10`, `11` and `19` are read off the two rows of puzzle 7 visible under puzzle 6.

## Solver

`player/solver/src/plugins/kurodoko` proves uniqueness at create/edit (the auto-solve gate)
and stores the shading for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per cell ("unshaded") and, per clue, one for each cell in line with it ("the
  clue sees it": it and every cell between are unshaded). Each clue sees exactly its number,
  itself included.
- That the unshaded cells are one area is enforced lazily: clauses are added when an answer
  breaks it.
- Checked against brute force on 3,000 random boards up to 4x4. Over 40 variable orders each,
  the 9x9 samples take ~5 ms and the 17x17 at most 80 ms.

## Android port

- **Player:** `KurodokoEngine` (`ShadeMarkEngine`, key `"col,row"`, the shared tap cycle
  through `vm::tapShadeCell`; `shadeGroup` returns nothing for a clue cell) and
  `KurodokoBoard` on `ZoomableBoard`, with `liveValidate` from the ported rules.
- **Admin review editor** (`KurodokoAuthoring`, `KurodokoEditor`), modelled on the Nurikabe
  clue editor: tap a cell, then type its number (blank for none); delete the selected cell's
  row or column, and add rows or columns at any edge (`GridEdgeControls`); problems list.
  `KurodokoMiniBoard` for the batch tile.
- Not a picture puzzle, not incubating.

# Misc

## Coordinate convention

- Cells `cells[row][col]`, zero-based.
- Player values: `"col,row"` → `1` shaded / `2` dot, unset omitted; clue cells never stored.
