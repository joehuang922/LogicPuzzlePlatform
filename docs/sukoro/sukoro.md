# Sukoro (数コロ)

**Puzzle Type ID:** 74

## Question structure description

A rectangular grid of thin solid lines with a thick outer border and no rooms. Some cells
hold a given number from 1 to 4; every other cell is empty. The samples are 10x10.

### Canonical JSON structure

Puzzle 1 ([board-sukoro-1.jpg](board-sukoro-1.jpg)):

```json
{
  "cells": [
    [1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 2, 4, 0, 3, 0, 1],
    [3, 0, 4, 0, 0, 2, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 2, 0, 2],
    [1, 0, 3, 0, 3, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 4, 0, 4, 0, 2],
    [2, 0, 4, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 2, 0, 0, 1, 0, 1],
    [2, 0, 4, 0, 3, 4, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 2, 0, 2]
  ]
}
```

- `cells`: `height x width` integers. `0` = no given, `1`-`4` = a given.

### Sample images

- [board-sukoro-1.jpg](board-sukoro-1.jpg): puzzle 1, with the top of puzzle 2 below it.
- [board-sukoro-2.jpg](board-sukoro-2.jpg): puzzle 2, with the bottom of puzzle 1 above it.
- [board-sukoro-3.jpg](board-sukoro-3.jpg): puzzle 3.
- [rules.jpg](rules.jpg): the rule text, with parts of puzzles 1 and 3 and of the example.
  No whole board.

Transcribed by hand and solved with CP-SAT under the rules below, puzzles 1, 2 and 3 each
have exactly one answer.

## Answer structure description

The finished numbers, givens included, and the player's marks.

### Canonical JSON structure

Answer to puzzle 1 (`marks` left out, as in the solver's stored answer):

```json
{
  "numbers": [
    [1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    [2, 0, 2, 0, 2, 4, 2, 3, 2, 1],
    [3, 2, 4, 2, 3, 2, 0, 0, 0, 0],
    [2, 0, 2, 0, 0, 0, 0, 2, 3, 2],
    [1, 0, 3, 2, 3, 2, 0, 3, 4, 3],
    [0, 0, 2, 0, 2, 4, 2, 4, 3, 2],
    [2, 3, 4, 1, 0, 2, 0, 2, 0, 0],
    [3, 4, 3, 0, 2, 3, 0, 1, 0, 1],
    [2, 3, 4, 2, 3, 4, 2, 0, 2, 3],
    [0, 0, 1, 0, 0, 2, 3, 2, 3, 2]
  ]
}
```

- `numbers`: `height x width`. `0` = no number, `1`-`4` = a number, givens filled in.
- `marks`: optional, same size. `0` = none, `1` = ○ (a number goes here, not known yet),
  `2` = × (stays empty). Marks don't count for the rules.

## Rules

1. Put a number from 1 to 4 in some of the empty cells. The other cells stay empty.
2. A number is how many of its orthogonally adjacent cells hold a number. This goes for the
   givens and for the numbers the player writes.
3. Equal numbers may not be orthogonally adjacent.
4. All the numbers form one orthogonally connected group.

### Success finishing criteria

Every number equals its count of numbered neighbours, no two equal numbers are orthogonally
adjacent, and all numbers are one connected group. Marks are never required and are ignored.

## Puzzle Player

### Interactions

- Click/tap a cell without a given to select it, then enter one of:
  - `1`-`4`: the number;
  - ○: a number goes here (keyboard `O`);
  - ×: no number goes here (keyboard `X`);
  - clear (Delete / Backspace / `0`).
- Entering anything replaces what the cell held. ○ and × are the marks the rules page
  recommends.
- Desktop: keyboard, with arrow keys to move the selection. **Right-click** is a shortcut
  that cycles unset → × → ○ → unset without selecting; it leaves a written number alone.
- Mobile: a bar at the bottom with 1-4, ○, ×, clear (`⌫`, so it isn't taken for ×) and
  dismiss.
- No pencil notes.
- **Appearance:** white cells, thin solid grid lines, thicker outer border. Givens bold
  black, player numbers blue, ○ and × smaller and gray.
- **Errors: On** (`liveValidate`), drawn red, only for what is already broken:
  - two equal numbers side by side (both cells);
  - a number with too many neighbours that hold a number or ○;
  - a number that can't be reached any more: too few neighbours that aren't ×;
  - numbers cut off from the rest by × cells: every separate group but the largest.
- Rules live in `sukoroRules.ts` with `sukoroRules.test.ts`; the Android engine ports the
  same functions.

### Progress calculation

`(cells without a given that hold a number or × / cells without a given) * 100`. A ○ doesn't
count: its number is still to be found. Solving without × completes the puzzle below 100%.

## Puzzle Editor

### Interactions

- Click a cell and type `1`-`4`; empty or `0` clears it.
- `+` / `−` buttons add or remove the bottom row and the right column.

### Format problems (hard block, also in the API's `semanticChecks`)

- A ragged grid (rows of different lengths). The schema already limits values to 0-4.

### Misread warnings (overridable)

- No givens.
- Two equal givens side by side.
- A given bigger than its number of neighbouring cells (a `4` on an edge, a `3` or `4` in a
  corner).

## Puzzle Parser

`parsers/src/puzzle_parsers/sukoro/`.

- **Board and grid:** `rectify_board` (which flattens) → solid grid lines. Two of the photos
  also show a cut-off neighbouring board; the border finder must take the whole one.
- **OCR:** EasyOCR through `cell_ocr.read_grid_clues`, `allow_multi_digits=False` (single
  digits by rule) and `max_value=4`. No Gemini.
- **Tests:** the three boards are pinned as `<sample>.canon.json` and read exactly at full
  size, 2000px and 1200px (`tests/test_sukoro_parser.py`).

## Solver

`player/solver/src/plugins/sukoro` proves uniqueness at create/edit (the auto-solve gate) and
stores the numbers for the on-track check. It uses the SAT solver (`src/sat/`).

- A variable per cell ("holds a number") and one per cell and number. A cell that holds `n`
  has exactly `n` neighbours that hold a number, and equal numbers can't be adjacent. Which
  cells hold a number settles every number, so those variables alone tell answers apart.
- That the numbers are one group is enforced lazily: clauses are added when an answer breaks
  it.
- Checked against brute force on 3,000 random boards up to 4x4. Over 40 variable orders each,
  the 10x10 samples take ~5 ms and at most 12 ms.

## Android port

- **Player:** `SukoroEngine` (key `"col,row"`) and `SukoroBoard` on `ZoomableBoard`: tap a
  cell, then use the digit bar with 1-4, ○, × and clear. `liveValidate` from the ported
  rules. Not a shade-or-mark puzzle, so not `ShadeMarkEngine`.
- **Admin review editor** (`SukoroAuthoring`, `SukoroEditor`): tap a cell, then set its given
  from a 1-4 digit bar or clear it; add and delete rows and columns as in Kurodoko's editor;
  problems list. `SukoroMiniBoard` for the batch tile.
- Not a picture puzzle, not incubating.

# Misc

## Coordinate convention

- Cells `cells[row][col]`, zero-based.
- Player values: `"col,row"` → `1`-`4` a number, `5` ○, `6` ×; unset omitted. Givens are
  never stored.
