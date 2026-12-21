# Balloon Box (風船箱)

**Puzzle Type ID:** 70 (incubating: a provisional title, 仮題, from a magazine readers' corner)

## Question structure description

A rectangular grid with dashed grid lines and a solid outer border. Some cells are printed grey
(halftone) and some white cells hold a number. Numbers only sit in white cells.

The player draws **sets**. A set is one **balloon** (風船) plus one **string** (ヒモ):

- A balloon is a rectangle of grey cells, traced along the dashed lines. A grey area can be split
  into several balloons.
- A string runs through cell centres, horizontally and vertically. It starts at a number and ends
  in one cell of its balloon.

### Canonical JSON structure

The rules page's example (5 rows × 5 columns):

```json
{
  "cells": [
    [ 0,  0, 0, -1, -1],
    [ 0, -1, 1, -1, -1],
    [ 0,  0, 2,  0, -1],
    [-1, -1, 3,  0,  4],
    [-1, -1, 0,  0,  0]
  ]
}
```

- `cells`: `rows × cols` integers. `-1` = grey cell, `0` = white cell, `n ≥ 1` = white cell with
  clue `n`.
- In a valid puzzle the clues add up to the number of grey cells. Every grey cell is in exactly one
  balloon, and every balloon has exactly one number.

### Sample images

Photos of magazine pages. Each shows parts of neighbouring puzzles.

- [balloon-box-board-1.jpg](balloon-box-board-1.jpg): puzzle ①, 8×8. The top of puzzle ② is also
  visible, partly covered by a thumb.
- [balloon-box-board-2.jpg](balloon-box-board-2.jpg): puzzle ②, 10×10. The bottom of ① and the top
  of ③ are also visible.
- [balloon-box-board-3.jpg](balloon-box-board-3.jpg): puzzle ③, 10×10. The bottom of ② is also
  visible, partly covered by a finger.
- [balloon-box-board-4.jpg](balloon-box-board-4.jpg): puzzle ④, 10×10. The next type's rules start
  below it.
- [balloon-box-example.jpg](balloon-box-example.jpg): the rules, with the 5×5 example and its
  answer.

## Answer structure description

The string segments and the balloon walls.

### Canonical JSON structure

The answer to the example above:

```json
{
  "lines": {
    "h": [[1, 1, 1, 0], [0, 1, 0, 0], [1, 1, 0, 1], [0, 0, 1, 0], [0, 1, 1, 1]],
    "v": [[1, 0, 0, 0, 0], [1, 0, 0, 0, 0], [0, 0, 0, 1, 0], [0, 0, 0, 0, 1]]
  },
  "walls": {
    "h": [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]],
    "v": [[0, 0, 0, 1], [0, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
  }
}
```

The four sets are:

| Number | String | Balloon |
| --- | --- | --- |
| 1 | (1,2) → (1,1) | (1,1) |
| 2 | (2,2) → (2,1) → (2,0) → (1,0) → (0,0) → (0,1) → (0,2) → (0,3) | (0,3)–(1,3) |
| 3 | (3,2) → (3,3) → (2,3) → (2,4) | (0,4)–(2,4) |
| 4 | (3,4) → (4,4) → (4,3) → (4,2) → (4,1) | (3,0)–(4,1) |

Fields (`h`/`v` name the orientation of the drawn line, as in Yajilin for strings and Nikuzuke for
walls):

- `lines.h`: `rows × (cols-1)`. `1` = a string segment between `(r,c)` and `(r,c+1)`.
- `lines.v`: `(rows-1) × cols`. `1` = a string segment between `(r,c)` and `(r+1,c)`.
- `walls.h`: `(rows-1) × cols`. `1` = a balloon wall between `(r,c)` and `(r+1,c)`.
- `walls.v`: `rows × (cols-1)`. `1` = a balloon wall between `(r,c)` and `(r,c+1)`.

Walls only count between two grey cells. A grey cell and a white cell always have a balloon edge
between them, so it is never stored.

## Rules

1. Draw some sets on the board. A set is one balloon plus one string.
2. A balloon is a rectangle (a square counts) of grey cells, outlined along the dashed lines.
3. A string connects cell centres horizontally and vertically. It starts at a number and ends in
   one cell of its balloon. That balloon has as many cells as the number.
4. Every cell belongs to a set: every grey cell is in a balloon, and every white cell is on a
   string. No cell belongs to two sets.

So a string only runs through white cells, apart from its last cell. It never branches or crosses
itself, and it never passes through another number.

### Success finishing criteria

With the drawn walls (counted only between two grey cells) and string segments:

- **Balloons.** The grey cells split into balloons: the grey areas the walls separate. Every
  balloon is a filled rectangle, with no wall inside it.
- **Strings, cell by cell:**
  - a number cell has exactly 1 segment;
  - every other white cell has exactly 2 segments;
  - a grey cell has at most 1 segment, and no segment joins two grey cells.
- **Sets.**
  - Each string, followed from its number, ends in a grey cell.
  - That cell's balloon has as many cells as the number.
  - Every balloon has exactly one string ending in it.
- A white loop that touches no number breaks the per-cell rules only through its set: it reaches no
  number, so it isn't a set. A board with such a loop is not solved.

## Puzzle Player

### Interactions

- **Strings: drag.** Press on a cell and drag through neighbouring cells, as in Country Road and
  Masyu. If the first edge crossed was already drawn the drag erases, otherwise it draws. Segments
  may be drawn into grey cells, since a string ends there.
- **Walls: click.** A click without dragging, near the dashed line between two grey cells, toggles
  a balloon wall there. A click elsewhere does nothing. There are no cell marks: every white cell
  ends up on a string.
- Right-click on a cell erases the string segments touching it.
- **Errors: On** (`liveValidate`):
  - a white cell with 3 or more segments, or a grey cell with 2 or more, is tinted red;
  - so is a segment joining two grey cells;
  - a number with 2 or more segments turns red;
  - once a number's string ends in a balloon, the number turns red, and the balloon is outlined in
    red, when the balloon isn't a rectangle or its size differs from the number;
  - a balloon reached by two strings is outlined in red.

  Grey areas that no string has reached yet aren't judged, because walls still to come may split
  them.
- Rules live in `balloonBoxRules.ts` (balloons, string tracing, errors, completion, progress), with
  `balloonBoxRules.test.ts`. The Android engine ports the same functions.

### Appearance

- White paper, `#bbb`-style dashed grid lines and a thick `#222` outer border, as in the print.
- Grey cells are filled with `ROOM_SHADE`, the shared room shade. (Balloon walls play the part of
  room borders, and the shade follows board themes.)
- The edges of each balloon are drawn as thick `#222` lines, so they read as the printed answer's
  balloon outlines:
  - where a grey cell meets a white cell or the border;
  - every wall the player draws.

  The thick lines appear from the start around each grey area. Walls subdivide them.
- Numbers are drawn in black, centred.
- Strings are drawn as the player's line (`player-line` on web, `drawPlayerLine` on Android) between
  cell centres, on top. Error segments are red.

### Progress calculation

`(cells in finished sets / all cells) * 100`, as agreed:

- every white cell that a string segment touches counts;
- the grey cells of a balloon count when the balloon is a rectangle and exactly one string ends in
  it.

An empty board scores 0.

## Puzzle Editor

### Interactions

Mode chips above the board:

- **Grey:** click a cell to toggle grey ↔ white. A grey cell loses its number.
- **Numbers:** click a cell to select it and type its number (blank or `0` clears it). Typing a
  number into a grey cell makes it white.
- Rows / Cols inputs resize the grid, keeping cells that still fit. New cells are white.
- The JSON textarea is the source of truth, synced both ways.

### Format problems (hard block, also in the API's `semanticChecks`)

- A ragged grid.
- A value below `-1`, or one that isn't an integer.

### Misread warnings (overridable)

- No numbers.
- No grey cells.
- The numbers don't add up to the number of grey cells.
- A number bigger than the largest grey area.

## Puzzle Parser

`parsers/src/puzzle_parsers/balloon_box/`. Grid lines are **dashed** inside, with a solid outer
border.

1. **Board.**
   - The shared `rectify_board` finds and flattens the board.
   - Every sample also shows parts of other boards, so the parser reads the largest board that is
     fully in view.
   - The lines come from `auto_detect_grid_lines` (dashed lines).
2. **Grey cells.**
   - A cell is grey when the middle of its crop (`cell_ocr.crop_cell`, inset margin) is darker than
     paper.
   - The cut sits between the two brightness clusters of all cells, on a lighting-normalised image.
     That way a page curl, a shadow or a finger's shade doesn't turn white cells grey.
   - A digit's ink is kept out by testing a ring of the cell rather than its centre, or by taking a
     high percentile.
3. **Numbers.**
   - The numbers are plain dark digits on white cells, read through the shared `read_grid_clues`
     with `allow_multi_digits=True`, since a balloon may exceed 9 cells.
   - Type 70 joins `_OCR_TYPES`.
   - Numbers on grey cells are dropped, since a clue can't sit there.
4. **Validation.** `validate()` checks that `cells` is rectangular, with values ≥ -1.
5. **Samples.**
   - `balloon-box-board-{1..4}.canon.json` are hand-checked against the photos.
   - Each is solved with CP-SAT and must have exactly one solution.
   - They are pinned in `tests/test_balloon_box_parser.py` at full size and at 2000 px.

## Android

### Player

- `BalloonBoxEngine` ports `balloonBoxRules.ts`, with the same `userValues` keys.
- `BalloonBoxBoard` draws on `ZoomableBoard`:
  - drags draw or erase strings, as Country Road;
  - `onTapPrecise` toggles the wall on the nearest dashed line between two grey cells.

  It supports `liveValidate` and has the same look as web.

### Admin authoring

- `BalloonBoxAuthoring` works on the canon:
  - **Grey** mode: tap a cell to toggle grey ↔ white;
  - **Numbers** mode: tap a cell to cycle its number up, long-press to clear it, as other number
    editors do;
  - rows and columns can be added or removed at the bottom and right.
- `formatProblems` ports the web editor's, and `problems` adds the misread warnings.
- `BalloonBoxMiniBoard` is the batch tile: grey cells and numbers, framed red when the draft has
  problems.

### Thumbnail

Not a picture puzzle: no live preview and no solved thumbnail.

# Misc

## Coordinate convention

- Cells are `cells[row][col]`, row 0 at the top and col 0 at the left.
- Player values:
  - `"h:r,c"` → `1`: string segment between `(r,c)` and `(r,c+1)`;
  - `"v:r,c"` → `1`: string segment between `(r,c)` and `(r+1,c)`;
  - `"wh:r,c"` → `1`: wall between `(r,c)` and `(r+1,c)`;
  - `"wv:r,c"` → `1`: wall between `(r,c)` and `(r,c+1)`.

  An absent value or `0` means not drawn.
- The persisted answer is `{ lines: {h, v}, walls: {h, v} }` as above.
