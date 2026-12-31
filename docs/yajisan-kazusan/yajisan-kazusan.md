# Yajisan-Kazusan (やじさんかずさん)

**Puzzle Type ID:** 75

## Question structure description

A rectangular grid of thin solid lines with a thick outer border and no rooms. Some cells
hold a clue, a number with an arrow (up, down, left or right); the others are empty. Unlike
Yajilin, a clue cell may be shaded, and its clue then says nothing. Numbers far too big for
the board are therefore normal: they are false and their cells are shaded.

### Canonical JSON structure

As Yajilin. The example on the rules page ([rules.jpg](rules.jpg)):

```json
{
  "cells": [
    [{"dir": "down", "num": 1}, null, null, null, null, null, {"dir": "down", "num": 1}],
    [null, {"dir": "down", "num": 3}, {"dir": "up", "num": 2}, {"dir": "up", "num": 1}, null, null, null],
    [null, {"dir": "down", "num": 2}, null, null, null, null, null],
    [null, {"dir": "right", "num": 0}, null, {"dir": "up", "num": 2}, null, {"dir": "up", "num": 2}, null],
    [null, null, null, null, null, {"dir": "left", "num": 3}, null],
    [null, null, null, {"dir": "right", "num": 2}, {"dir": "right", "num": 0}, {"dir": "left", "num": 2}, null],
    [{"dir": "right", "num": 1}, null, null, null, null, null, {"dir": "left", "num": 1}]
  ]
}
```

- `cells`: `height x width`. `null` = no clue, `{"dir", "num"}` = a clue.
  - `dir`: `"up"`, `"down"`, `"left"` or `"right"`.
  - `num`: integer `>= 0`, the shaded cells in that direction, if the clue's cell is unshaded.

### Sample images

- [board-yajisan-kazusan-1.jpg](board-yajisan-kazusan-1.jpg): puzzle 1 (10x10), with parts of
  the example above it and the left edge of puzzle 2.
- [board-yajisan-kazusan-2.jpg](board-yajisan-kazusan-2.jpg): puzzle 2 (10x10), with parts of
  the example's boards above it and the right edge of puzzle 1.
- [board-yajisan-kazusan-3.jpg](board-yajisan-kazusan-3.jpg): puzzle 3 (10x10), with the right
  edge of puzzle 2.
- [rules.jpg](rules.jpg): the rule text and the 7x7 example, with its answer.

Transcribed by hand and solved with CP-SAT under the rules below, puzzles 1, 2 and 3 and the
example each have exactly one answer; the example's is the printed one. In those answers 8, 12
and 18 of the clues of puzzles 1, 2 and 3 are shaded.

## Answer structure description

The shared per-cell state grid (Nurikabe, Hitori, Kurodoko).

### Canonical JSON structure

Answer to the example:

```json
{
  "states": [
    [1, 0, 0, 1, 0, 1, 0],
    [0, 0, 1, 0, 0, 0, 0],
    [0, 1, 0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0, 0, 0],
    [0, 1, 0, 0, 0, 1, 0],
    [0, 0, 1, 0, 1, 0, 1],
    [0, 1, 0, 0, 0, 0, 0]
  ]
}
```

- `states`: `height x width`. `0` = unset, `1` = shaded, `2` = dot (marked unshaded). Clue
  cells can hold any of them. Only `1` counts for the rules.

## Rules

1. Shade some cells. Cells with a clue may be shaded too.
2. A number is how many shaded cells there are in the direction of its arrow, from the next
   cell to the edge of the board.
3. If a clue's own cell is shaded, the clue is void. It may be false, or happen to be true.
4. Shaded cells may not touch each other orthogonally. Touching at a corner is fine.
5. Shaded cells may not split the board: the unshaded cells form one orthogonally connected
   area.

### Success finishing criteria

Every clue in an unshaded cell is right, no two shaded cells are orthogonally adjacent, and
the unshaded cells (unset or dotted) are one connected area. Dots are never required.

## Puzzle Player

### Interactions

- As Hitori / Kurodoko: **left-click** any cell, clue cells included, cycles unset → shaded →
  dot → unset, **right-click** backwards. No drag.
- **Appearance:** white cells, thin solid grid lines, thicker outer border. Clues as printed:
  a left/right arrow above its number, an up/down arrow to the right of it. Shaded cells are
  dark `#333` (no rooms, so not `ROOM_SHADE`) and a clue on one turns white, so it can still
  be read. A dot is small and gray, centred on an empty cell and in a corner of a clue cell.
- **Errors: On** (`liveValidate`), outlined red:
  - two shaded cells side by side (both cells);
  - a clue whose cell is known to be unshaded (it has a dot, or a shaded cell next to it) and
    that is already wrong: too many shaded cells in its direction, or too few cells there
    without a dot to reach its number;
  - unshaded cells cut off from the rest: every separate area but the largest.
  - A wrong clue whose cell could still be shaded isn't marked: that is a step of the
    solution, not a mistake.
- Rules live in `yajisanKazusanRules.ts` with `yajisanKazusanRules.test.ts`; the Android
  engine ports the same functions.

### Progress calculation

`(cells that are shaded or dotted / all cells) * 100`, clue cells included, as they are to be
decided too. Solving without dots completes the puzzle below 100%.

## Puzzle Editor

### Interactions

As Yajilix, without the kinds:

- Click a cell to select it. Digits set its number (two keystrokes in a row build 10+), arrow
  keys its direction, Delete / Backspace clears it. An empty cell becomes a clue `0 ↑` first.
- A toolbar does the same by mouse: ↑ → ↓ ←, − / + and Clear.
- `+` / `−` buttons add or remove the bottom row and the right column.

### Format problems (hard block, also in the API's `semanticChecks`)

- A ragged grid (rows of different lengths). The schema covers `dir` and `num`.

### Misread warnings (overridable)

- No clues.
- An arrow pointing straight off the board.
- A number as big as the board's longer side or bigger (`10` or more on a 10x10). A number
  that is merely too big for its line is **not** a warning: such clues are part of the puzzle.

## Puzzle Parser

`parsers/src/puzzle_parsers/yajisan_kazusan/`.

- **Board and grid:** `rectify_board` (which flattens) → solid grid lines. Every photo also
  shows parts of neighbouring boards; the border finder must take the whole one.
- **Clues:** a number with an arrow can't be read by EasyOCR (CLAUDE.md reserves arrows for
  Gemini), so cells go through `cell_classify.classify_cells` with `DirectedIntegerTarget`, as
  Yajilin. Not in `_OCR_TYPES`.
- **Risk:** a misread number can't be told by its size, as false clues are normal. The
  solver's uniqueness check is the safety net.
- **Tests:** the three boards pinned at full size, 2000px and 1200px with the Gemini reads stubbed;
  live reads of the three photos (2000px) checked during the build: all 81 clues right.

## Solver

`player/solver/src/plugins/yajisan-kazusan` proves uniqueness at create/edit (the auto-solve
gate) and stores the shading for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per cell ("unshaded"). Each clue counts the shaded cells of its line, unless its
  own cell is shaded.
- That the unshaded cells are one area is enforced lazily: clauses are added when an answer
  breaks it.
- Checked against brute force on 3,000 random boards up to 4x4. Over 60 variable orders each,
  the 10x10 samples take ~4 ms, at most 12 ms.

## Android port

- **Player:** `YajisanKazusanEngine` (`ShadeMarkEngine`, key `"col,row"`, the shared tap cycle
  through `vm::tapShadeCell`, on clue cells too) and `YajisanKazusanBoard` on `ZoomableBoard`,
  with `liveValidate` from the ported rules.
- **Admin review editor** (`YajisanKazusanAuthoring`, `YajisanKazusanEditor`): tap a cell to
  select it, then set its number and arrow or clear it, as Yajilin's clue editor; add and
  delete rows and columns; problems list. The canon is Yajilin's, so the draft, its edits and
  the batch tile are too (`YajilinDraft`, `YajilinAuthoring`, `YajilinMiniBoard`).
- Not a picture puzzle, not incubating.

# Misc

## Coordinate convention

- Cells `cells[row][col]`, zero-based.
- Player values: `"col,row"` → `1` shaded / `2` dot, unset omitted; clue cells included.
