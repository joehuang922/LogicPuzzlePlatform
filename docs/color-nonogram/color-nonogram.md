# Color Nonogram (カラーロジック)

**Puzzle Type ID:** 71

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

- **Buttons below the board:** one square per palette color, then the cross and the
  eraser. The first color is selected at the start.
- **Drag or click** paints with the selected tool. Painting (and crossing) fills **unset
  cells only**, so a drag never overwrites an answered cell. Starting on a cell that
  already holds the tool's own mark clears that mark along the drag, and leaves others.
  To change a cell to another color, clear it first. The eraser clears any mark.
- **Right-drag** crosses (web). **Keyboard (web):** `1`..`8` select a color, `X` the
  cross, `E` the eraser.
- A clue number fades once its run has a single possible place and is painted there.
- **Errors: On** (`liveValidate`): a line's clue is outlined red when its marks can no
  longer fit it (the line solver finds no arrangement).
- **On-track check:** a colored cell must have the stored solution's color, a crossed
  cell must be empty there.
- **Hint:** the easiest next step (see Solver), with its lines tinted; "Show cells" shows
  the cells it settles and "Fill them in" marks them.
- On Android: the same buttons, drag painting and hints; two fingers pan and zoom, and a
  drag in a clue band scrolls clues too long for it.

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

- **Palette:** each color shows its totals, rows against columns, because a color or digit
  misread shows up there first. A dropdown renames a misnamed color (trading names if the
  new one is already in the palette); Remove is off while a clue uses the color.
- **Clues:** one text field per line, counts with a color letter: `3b 1b 1k 8b` (`k`
  black, `r` red, `o` orange, `y` yellow, `g` green, `b` blue, `p` purple, `i` pink, `n`
  brown, `a` gray). Empty or `0` is a line with nothing to paint, and a color not in the
  palette yet is added to it. The board above previews the clues.
- Rows and columns can be added at either end and deleted anywhere.
- Format problems block saving. A palette color no clue uses is only a warning.

Android's review editor is the same: `ColorNonogramEditor.kt`.

## Solver

`player/solver/src/plugins/color-nonogram/`, registered for type 71. Each cell's domain is
a bitmask of empty and the palette colors. The line solver places runs as Nonogram's does,
but requires the separator only between runs of the same color; propagation, one-cell
probing and search follow. The API's gate rejects puzzles without a unique solution and
stores it.

Hint ladder, easiest first:

0. a line whose marks can't fit its clue
1. a line with one arrangement left
2. painted cells every arrangement of a line agrees on
3. cells no block of a line can reach
4. **crossing colors:** the row and the column each leave a cell several values but share
   only one
5. a cell where every value but one leads to a contradiction
6. reveal one cell from the stored solution

`ColorNonogramHinter.kt` ports the line solver and the ladder for offline hints.

## Puzzle Parser

`parsers/src/puzzle_parsers/color_nonogram/`. Digits go through the shared EasyOCR path
(`cell_ocr.read_cells`, `allow_multi_digits=True`); type 71 is in `_OCR_TYPES`.

- **Grid:** the colored clue blocks and dashed clue lines defeat Nonogram's line
  detection, so `grid_detector.py` finds the playable cells instead: they are the only
  paper-colored regions closed on all four sides. They are linked into a lattice and warped
  to 64 px per cell. It doesn't use `rectify_board`; the page's curl over the clue areas is
  followed cell by cell outward from the board.
- **Run or padding:** a clue cell with a colored ground is a run, a paper one is padding.
- **Color:** each ground is measured against its line's own page white, stretched for a
  washed-out black, and takes the nearest ink in CIELAB (`INKS` in `colors.py`; the
  thresholds are all in that file). Only black, red, orange and blue have been checked
  against a real page.
- **Digits:** each crop is turned dark on light by its ground color before OCR. A number
  that can't be read becomes 1, which the color totals then flag.
- **Known limits:** strong blur reads some 4s as 1, and a badly overexposed photo can lose
  an edge row. Both leave the color totals unequal, so the editor blocks saving until fixed.

## Misc

### Coordinate convention

Player values are keyed `"col,row"`, as in Nonogram. The value is the answer grid's:
`0` unset, `1..n` a palette color, `-1` crossed.
