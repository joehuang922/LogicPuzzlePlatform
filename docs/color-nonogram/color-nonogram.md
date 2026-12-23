# Color Nonogram (カラーロジック)

**Puzzle Type ID:** 71

**Status:** draft, not implemented yet.

A nonogram whose clues and filled cells have colors. Each clue number is printed on a
colored ground, and its run is filled in that color. The filled cells draw a colored
picture, so this is a picture puzzle. Not incubating.

It is a separate type from Nonogram (6): a cell has more than two states, blocks of
different colors may touch, and an app that only knows type 6 would misread the clues.

## Question structure description

A grid of `rows` × `cols` empty cells, row clues on the left and column clues on top.
Each clue is a list of runs, and each run has a length and a color from the puzzle's
palette (printed below the board as colored pencils).

### Canonical JSON structure

```json
{
  "palette": ["red", "black"],
  "rowClues": [
    [{ "count": 2, "color": 1 }, { "count": 1, "color": 2 }],
    [{ "count": 1, "color": 1 }, { "count": 1, "color": 1 }],
    []
  ],
  "colClues": [
    [{ "count": 2, "color": 1 }],
    [{ "count": 1, "color": 1 }],
    [{ "count": 1, "color": 2 }, { "count": 1, "color": 1 }]
  ]
}
```

- `palette`: 1 to 8 distinct color names, from `black`, `red`, `orange`, `yellow`,
  `green`, `blue`, `purple`, `pink`, `brown`, `gray`. Names, not hex values: each client
  picks the shade, so the same red is drawn everywhere whatever the photo's lighting.
- `rowClues` / `colClues`: one list per row (top to bottom) / column (left to right).
  Each run is `{ count, color }`, `count` ≥ 1, `color` a **1-based** index into
  `palette`, the same number the answer grid stores. An empty line is `[]`.
- Dimensions are derived: `rows = rowClues.length`, `cols = colClues.length`.
- **Format rules** (the editor and the API's `semanticChecks` both enforce them): every
  `color` is in the palette; a clue fits its line (sum of counts, plus one for each pair
  of neighbouring runs of the **same** color); and **for each color**, the row clues and
  the column clues sum to the same number of cells.

### Sample images

- [board-color-nonogram-1.jpg](board-color-nonogram-1.jpg) — 25×25, 4 colors, Q9
  「暮れゆく秋の情景」, a phone photo, cropped below the color key. Canon:
  [board-color-nonogram-1.canon.json](board-color-nonogram-1.canon.json), transcribed by
  hand; it has exactly one solution (line logic alone solves it), a pagoda: answer ③ 仏塔.

## Answer structure description

Each cell's state, crosses included so that a saved game reloads with its marks.

### Canonical JSON structure

```json
{
  "cells": [
    [1, 1, 2],
    [1, -1, 1],
    [0, 0, 0]
  ]
}
```

- `cells`: rows × cols. `0` = unset, `1..n` = filled with that palette color, `-1` =
  crossed (a solving aid). Unlike Nonogram, `2` is a color here, not a cross.

## Rules

- Fill some cells. Each row's and column's filled runs match its clue, in order, in
  length and in color.
- Between two neighbouring runs of the **same** color there is at least one empty cell.
- Two neighbouring runs of **different** colors may touch or have empty cells between.

### Success finishing criteria

Every row and every column matches its clue.

## Puzzle Player

### Interactions

Nonogram's, with one paint button per color:

- **Buttons below the board:** one square per palette color, then the cross. The first
  color is selected at the start.
- **Drag or click** paints the selected state. Starting on a cell already in that state
  erases to unset; starting on any other cell overwrites it. Right-drag crosses (web).
- **Keyboard (web):** `1`..`8` select a color, `X` the cross.
- A clue number dims once its run is settled, as in Nonogram.
- **Errors: On** (`liveValidate`): a line's clue is outlined red when its marks can no
  longer fit it (the line solver finds no arrangement).
- **On-track check:** a colored cell must have the stored solution's color, a crossed
  cell must be empty there.
- No Hint button for now: Nonogram's hint ladder works on two states and isn't ported.
- On Android: the same buttons and drag painting; two fingers pan and zoom.

### Appearance

- White cells, thin grey solid lines, thick lines every 5 cells. Crossed cells show a
  small grey X.
- Each clue number sits on its color, in white or dark ink, whichever contrasts more.
- **Preview panel** (not readonly): the filled cells in their colors on `#d9d9d9`.
- **Solved thumbnail (Android):** the picture in its colors, empty cells white.
- Board themes recolor the paper, grid and ink, never the palette colors.

### Progress calculation

As Nonogram: `(cells filled or crossed / all cells) × 100`.

## Puzzle Editor

### Interactions

- Rows and columns are numeric inputs. The palette is a row of color swatches to add,
  change or remove; removing one that a clue uses is listed as a format problem.
- Each line's clue is a text field of counts with a color letter: `3b 1b 1k 8b`
  (`k` black, `r` red, `o` orange, `y` yellow, `g` green, `b` blue, `p` purple, `i` pink,
  `n` brown, `a` gray). The board beside it previews the clues in color.
- Format problems block saving. The per-color totals are listed, rows against columns,
  because a color or digit misread shows up there first.
- Misread warning (overridable): the solver finds no solution, or more than one.

On Android, the review editor shows the parsed board; tapping a line opens its clue,
where each run's count and color can be changed, and runs added or removed.

## Solver

`player/solver/src/plugins/color-nonogram/`, registered for type 71. Each cell's domain is
a bitmask of empty and the palette colors. The line solver places runs as Nonogram's does,
but requires the separator only between runs of the same color; propagation and search
follow. The API's gate then rejects puzzles without a unique solution and stores it.

## Puzzle Parser

`parsers/src/puzzle_parsers/color_nonogram/`. Digits go through the shared EasyOCR path
(`cell_ocr.read_cells`, `allow_multi_digits=True`); type 71 is in `_OCR_TYPES`.

- **Grid:** solid lines, thick every 5; clue areas have dashed lines. Reuses Nonogram's
  grid detection where it holds up against the colored clue blocks.
- **Run or padding:** a clue cell with a colored ground is a run, a paper-white one is
  padding, so no digit test is needed to tell them apart.
- **Color:** each run's ground color (the digit masked out) is measured against the
  page's white, clustered over the board, and each cluster named. Red and orange are the
  closest pair in the sample.
- **Digits:** white on black, red and blue; dark on orange. Each crop is converted to dark
  on light before OCR, by its ground color.
- **Check:** per-color totals of rows and columns must match; a mismatch is reported as a
  misread warning.

## Misc

### Coordinate convention

Player values are keyed `"col,row"`, as in Nonogram. The value is the answer grid's:
`0` unset, `1..n` a palette color, `-1` crossed.
