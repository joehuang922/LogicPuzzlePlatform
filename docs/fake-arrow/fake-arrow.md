# Fake Arrow (フェイクアロー)

**Puzzle Type ID:** 61 (incubating: a reader-invented type, 仮題, from one magazine
appearance in the オモロパズルのできるまで column, puzzles 1–5 by しんまけ. It brings the
"one lie per room" idea of shading puzzles to a loop puzzle.)

## Question structure description

A rectangular grid with dashed thin lines, divided into rooms by thick solid walls. Some
cells hold a white (outlined) arrow pointing up, right, down or left. Every room holds at
least one arrow.

### Canonical JSON structure

The rule sheet's 4x4 example:

```json
{
  "cells": [
    [0, 4, 4, 0],
    [3, 3, 0, 1],
    [0, 0, 1, 0],
    [0, 2, 0, 3]
  ],
  "grids": {
    "h": [[1, 1, 1, 0], [1, 1, 1, 1], [0, 0, 0, 0]],
    "v": [[0, 0, 0], [0, 0, 1], [0, 0, 0], [0, 0, 0]]
  }
}
```

Three rooms: the top row plus the cell below its right end, the other three cells of row
1, and the bottom two rows.

- `cells`: `rows x cols`. `0` = no arrow; `1` = ↑, `2` = →, `3` = ↓, `4` = ← (the same
  codes as Staring Arrows 2 and L-Ring).
- `grids.h`: `(rows-1) x cols`. `h[r][c] = 1` when a wall lies between cell `(r, c)` and
  `(r+1, c)`.
- `grids.v`: `rows x (cols-1)`. `v[r][c] = 1` when a wall lies between cell `(r, c)` and
  `(r, c+1)`.
- Rooms are the connected components of cells joined across `0` edges; the board's outer
  border is always a wall. Same walls format as Country Road.

### Sample images

- [rule.jpg](rule.jpg): the title, rules ①–④, the 4x4 example and its answer.
- [board-fake-arrow-1.jpg](board-fake-arrow-1.jpg): puzzle 1, 4x4, plus the top of puzzle 2
  under two fingers.
- [board-fake-arrow-2.jpg](board-fake-arrow-2.jpg): puzzle 2, 4x4, plus the top of puzzle 3
  and puzzle 1 under a thumb.
- [board-fake-arrow-3.jpg](board-fake-arrow-3.jpg): puzzle 3, 5x5, plus the top of puzzle 4;
  puzzles 1 and 2 under a hand.
- [board-fake-arrow-4.jpg](board-fake-arrow-4.jpg): puzzle 4, 5x5, plus the top of puzzle 5
  and puzzle 3 under a thumb.
- [board-fake-arrow-5.jpg](board-fake-arrow-5.jpg): puzzle 5, 6x6, plus puzzle 4 under a
  thumb.

All five puzzles and the rule example were transcribed by hand and solved with CP-SAT:
each has exactly one solution, and the example's matches the printed answer.

## Answer structure description

```json
{
  "edges": {
    "h": [[1, 1, 1], [0, 0, 1], [0, 0, 0], [1, 1, 0]],
    "v": [[1, 0, 0, 1], [1, 0, 1, 0], [1, 0, 1, 0]]
  },
  "fakes": [
    [0, 0, 0, 0],
    [0, 1, 0, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 1]
  ],
  "marks": [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ]
}
```

(The example's answer.)

- `edges.h`: `rows x (cols-1)`. `1` = a loop segment between `(r, c)` and `(r, c+1)`.
- `edges.v`: `(rows-1) x cols`. `1` = a loop segment between `(r, c)` and `(r+1, c)`.
- `fakes`: `rows x cols`. `1` = an arrow the player painted black (declared fake). Always
  `0` on cells without an arrow.
- `marks`: `rows x cols`. Solving aids, kept so they survive a reload, ignored when
  checking: `1` = × (the loop skips this cell; only on cells without an arrow), `2` = •
  (on an arrow cell: "this arrow is true"; on a plain cell: "the loop uses this cell").

The loop has no stored direction: the true (unpainted) arrows give it.

## Rules

1. Draw lines through some cells to make one closed loop that has a direction.
2. The loop runs through cell centres, horizontally and vertically. It never crosses or
   branches, and need not visit every cell.
3. The loop passes through every white arrow's cell, going straight there, and all white
   arrows point the same way round the loop. But every room (outlined by thick walls) holds
   exactly one wrong arrow: the loop misses it, turns in its cell, or passes it straight
   but against the other arrows' direction (or across it). Paint the wrong arrows black.
4. Black-painted arrow cells may not be orthogonally adjacent.

### Success finishing criteria

- The drawn segments form exactly one closed loop (every used cell has two segments, all
  connected; at least one segment drawn).
- Every room has exactly one painted arrow, and no two painted arrows are orthogonally
  adjacent.
- Every unpainted arrow is passed straight along its axis: its cell's two segments are the
  ones behind and ahead of the arrow.
- Orienting the loop by any one unpainted arrow, every unpainted arrow points along the
  loop, and every painted arrow does not (missed, turned, crossed, or passed backwards).
  If every arrow is painted (each room holds a single arrow), it's enough that one of the
  two orientations makes every painted arrow wrong.

## Puzzle Player

### Interactions

- **Drag to draw/erase** the loop (as Country Road / Masyu): press on a cell and drag
  through neighbouring cells. If the first edge crossed was already drawn, the drag erases;
  otherwise it draws.
- **Tap** a cell (no drag) to cycle it, one shared cycle with a cell-dependent meaning:
  - an arrow cell: white → black (fake) → • (true) → white;
  - a plain cell: none → × → • → none.

  Right-click cycles backwards on the web.
- **Errors: On** (`liveValidate`) marks only what more input can't fix:
  - a cell with three or more segments: segments drawn red;
  - two black arrows side by side: both outlined red;
  - a room with more than one black arrow: those arrows outlined red;
  - a room whose every arrow is marked • (no fake left): its arrows outlined red;
  - a • arrow the loop turns in, or crosses at right angles: outlined red;
  - once the loop is closed: a white or • arrow pointing against the loop's direction
    (set by the majority of unpainted arrows the loop passes straight) is outlined red.

### Appearance

- White paper, dashed thin lines, thick ink walls and border, as in the print.
- Arrows as in the print: a white (paper-filled) block arrow with an ink outline, filling
  most of the cell.
- A painted (fake) arrow: the cell fills with the shared `ROOM_SHADE` (black would hide the
  walls), and the arrow fills solid ink on it, like the printed answer's black arrows.
- × and • marks in muted gray (`#888`), under the loop; a • on an arrow cell sits in its
  top-left corner, clear of the arrow.
- Thin lines and walls come from Country Road's grid drawer (dashed thin lines, as Dumbbell).
- Loop: a thick dark stroke between cell centres, on top, tagged `player-line` (follows
  the chosen line style); error segments red.

### Progress calculation

`(cells decided / total cells) * 100`, rounded, where a cell is decided when a loop
segment touches it, or it is painted, or it carries a mark (× or •). As Country Road.

## Puzzle Editor

### Interactions

Mode chips above the board:

- **Walls**: click near a cell edge to toggle the wall there.
- **Arrows**: click a cell to cycle none → ↑ → → → ↓ → ← → none; right-click cycles
  backwards.
- Add / remove a row at the bottom and a column at the right.
- Walls are edited freely; nothing is refused or auto-fixed.

### Format problems (hard block, also in the API's `semanticChecks`)

- `cells`, `grids.h` and `grids.v` don't have matching dimensions, or the board is smaller
  than 2x2.
- A wall that doesn't close off a room (both sides still in the same room).
- A room with no arrow (it couldn't hold its one wrong arrow).

### Misread warnings (overridable)

- Only one room.

### Appearance

Same as the player view, with no loop; the edge under the pointer is highlighted in Walls
mode. Problem rooms / walls are outlined red.

## Puzzle Parser

`parsers/src/puzzle_parsers/fake_arrow/`.

- **Board and grid:** the shared `rectify_board` (which flattens) and `find_grid_lines`;
  thin lines are dashed, as L-Ring (the lattice fit handles dashed boards). Every sample
  also shows part of a neighbouring board, often under a finger; the complete one is picked.
- **Walls:** `grid_utils.classify_border_thickness`.
- **Arrows:** arrow cells go through `cell_classify.classify_cells(recognizer, crops,
  [SymbolTarget(...)])` on Gemini with codes 1–4 for up/right/down/left, as L-Ring. Crops
  come from `crop_cell`; the shared empty-cell test keeps blank cells out. No digits, so no
  EasyOCR and no entry in `_OCR_TYPES`.
- **Accuracy bar:** size, walls and arrow positions must be right; directions should be
  right on the samples, and the editor's click-to-cycle fixes misreads. Live Gemini read
  every arrow of all five boards right (at 2000px).
- **Board 3** is half under a hand, at 24% of the frame's height and 8% of its area: under
  the shared small-board contour pass's floors, while a weakly inked projection box (edge
  support ~0.57) around hand and page won. `find_quadrilateral_border` now takes, before
  such a box, a small bordered grid (down to 5% of the frame) whose edges are ink almost
  all round (support >= 0.9 and 0.25 over the box). The whole parser suite still passes.
- Board 3's photo is also blurred: its horizontal room wall inks at ~3.5-4.4, its vertical
  one at ~6, thin lines at 2.5 and under. Both readings close every room, so the shared
  wall classifier keeps or drops the horizontal wall depending on the exact scale (dropped
  at full size). Its test asserts the size, arrows and vertical wall, and either reading of
  the horizontal one; the review editor fixes a missed wall.
- The four other boards are pinned in `tests/test_fake_arrow_parser.py` at full size and
  at 2000px with the Gemini reads stubbed; their canons (and the rule example's, transcribed
  by hand) are `docs/fake-arrow/*.canon.json`, each with its unique CP-SAT solution in
  `*.solution.json`.

# Android port

- **Player:** `FakeArrowEngine` ports the web extractor, progress and completion
  (`fakeArrowRules.ts`) with the same keys; it implements `ShadeMarkEngine` so taps go
  through the shared cycle (`vm::tapShadeCell`: shaded = black arrow on an arrow cell, × on
  a plain cell; marked = •). `FakeArrowBoard` on `ZoomableBoard` draws the same look, with
  Country Road's drag for the loop (`drawPlayerLine`) and `liveValidate`.
- **Admin review editor** (`FakeArrowAuthoring`, `FakeArrowEditor`): mode chips **Walls**
  (tap a line to toggle its wall) and **Arrows** (tap a cell to cycle none → ↑ → → → ↓ →
  ← → none), add / remove a row and column at the bottom / right, and the problems list
  matching the web editor's. `FakeArrowMiniBoard` for the batch tile, framed red on
  problems.
- No thumbnail: not a picture puzzle.

## Solver

`player/solver/src/plugins/fake-arrow` proves uniqueness at create/edit (the auto-solve
gate) and stores the loop and the painted arrows for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per segment and per way along it, and one per arrow. An arrow is true exactly
  when the loop comes in from behind it and goes on ahead.
- That there is one loop is enforced lazily: a clause is added when an answer has several.
- As of 2026-12-28 no board is in production; the 5 printed ones are all unique and settle in a
  few ms.

# Misc

## Coordinate convention

- Cells are indexed `[row][col]`, row 0 at the top.
- Player values (as Country Road):
  - `"h:row,col"`: loop segment between `(row, col)` and `(row, col+1)`; `1` = drawn.
  - `"v:row,col"`: loop segment between `(row, col)` and `(row+1, col)`; `1` = drawn.
  - `"m:row,col"`: the tap cycle; `1` = shaded (black arrow on an arrow cell, × on a plain
    cell), `2` = •. Empty cells are omitted.
