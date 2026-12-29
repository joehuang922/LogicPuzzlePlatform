# Dumbbell (ダンベル)

**Puzzle Type ID:** 57 (incubating)

One of the magazine issue's four new reader-invented types, titled ダンベル(仮題)
(provisional title); its four puzzles are by four different authors. Incubating.

## Question structure description

A rectangular grid of **dashed** thin lines in a solid border, divided into rooms by thick
walls. Some rooms have a number printed in their top-left cell; the others have none.
Every room holds exactly one dumbbell in the solution.

### Canonical JSON structure

The rule sheet's 5x5 example
([board-dumbbell-example.canon.json](board-dumbbell-example.canon.json)):

```json
{
  "cells": [
    [3, 0, 0, 5, 0],
    [4, 0, 0, 0, 0],
    [0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0]
  ],
  "grids": {
    "h": [[1, 1, 1, 1, 0], [0, 1, 0, 0, 0], [0, 0, 0, 0, 0], [0, 1, 1, 1, 0]],
    "v": [[0, 0, 1, 0], [0, 1, 0, 1], [1, 0, 0, 1], [1, 0, 0, 1], [0, 1, 0, 0]]
  }
}
```

Country Road's (and Nuritwin's) canon:

- `cells`: rows x cols. `0` = no number; `N >= 1` = the room's number, in the cell where it
  is printed. At most one number per room.
- `grids.h`: (rows-1) x cols. `h[r][c] = 1` when a wall lies between `(r, c)` and `(r+1, c)`.
- `grids.v`: rows x (cols-1). `v[r][c] = 1` when a wall lies between `(r, c)` and `(r, c+1)`.
- Rooms are the connected components of cells joined across `0` edges; the outer border is
  always a wall.

Four rooms in the example: the top-left 1x3 (3), the right-hand hook from R1C4 down the right
edge and along the bottom to R5C3 (5), the left-hand L (4), and the unnumbered middle block.

### Sample images

- [board-dumbbell-1.jpg](board-dumbbell-1.jpg): the example and its answer above puzzle 1
  (8x8), with the edge of puzzle 4 at the right.
- [board-dumbbell-2.jpg](board-dumbbell-2.jpg): puzzle 2 (8x8) with the top of puzzle 3
  below, a finger over its bottom-right.
- [board-dumbbell-3.jpg](board-dumbbell-3.jpg): puzzle 3 (10x10), the bottom of puzzle 2
  above under a finger and the top of puzzle 4 below.
- [board-dumbbell-4.jpg](board-dumbbell-4.jpg): puzzle 4 (10x10), the bottom of puzzle 3
  above under a finger.
- [rules.jpg](rules.jpg): the title, the rules and the example with its answer.

Each board, transcribed (walls read with the shared wall classifier and checked, numbers by
hand) as `<sample>.canon.json` and solved exhaustively under the rules below, has exactly one
solution (`<sample>.solution.json`); the example's matches the printed answer.

## Answer structure description

The dumbbells, each as its two end cells, plus the player's marks.

### Canonical JSON structure

Answer to the example:

```json
{
  "dumbbells": [[0, 0, 0, 2], [0, 4, 4, 4], [1, 1, 4, 1], [1, 3, 3, 3]],
  "marks": [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]
}
```

- `dumbbells`: `[r1, c1, r2, c2]`, the two end cells (circles) of one dumbbell, with
  `(r1, c1)` before `(r2, c2)` in row-major order, sorted. Validated as a whole; a malformed
  one (diagonal, too short, off the board) simply fails.
- `marks`: rows x cols. `0` none, `1` = × (solving aid: no dumbbell here). Never validated.
- (The sample `<sample>.solution.json` files hold just `dumbbells`.)

## Rules

From the magazine (translated):

1. Place dumbbells on the board. A dumbbell is two circles joined by a straight horizontal or
   vertical bar that passes through at least one cell between them (so it covers 3 or more
   cells in a line).
2. Every room (outlined by thick walls) holds exactly two circles, and the two circles of a
   room are the two ends of one dumbbell. The bar may leave the room.
3. A room's number is how many cells its dumbbell covers, both circles included (bar cells in
   other rooms count too). In a room with no number the length is unknown.
4. Dumbbells never cross or overlap (no cell is covered twice). Two circle cells are never
   orthogonally adjacent.

### Success finishing criteria

- Every dumbbell is straight, inside the board and covers ≥ 3 cells.
- No cell is covered by two dumbbells.
- Every room holds exactly two circles, and they are the two ends of the same dumbbell (so
  there are exactly as many dumbbells as rooms).
- Every numbered room's dumbbell covers exactly that many cells.
- No two circle cells are orthogonally adjacent.

## Puzzle Player

### Interactions

- **Drag** from one cell to another in the same row or column to place a dumbbell with its
  circles at the two ends. The drag follows the axis it started along; while dragging the
  dumbbell is previewed. Released on a line of fewer than 3 cells, nothing is placed.
  A new dumbbell that would overlap an existing one replaces it (one dumbbell per cell).
- **Tap** a cell a dumbbell covers to remove that dumbbell. Tap an uncovered cell to toggle
  its × mark (right-click does the same on the web).
- **Errors: On** (`liveValidate`):
  - a room with more than two circles, or whose two circles belong to different dumbbells,
    is tinted red;
  - a numbered room whose dumbbell (both ends in it) has the wrong length has its number red;
  - two orthogonally adjacent circles are outlined red.
- Rules live in `dumbbellRules.ts` with `dumbbellRules.test.ts` (`rooms`, `dumbbellCells`,
  `validateDumbbell`, `brokenClues`, value helpers); the Android engine ports them.

### Appearance

- Dashed thin grid lines, thick room walls and border, as printed; numbers top-left in their
  cell.
- A dumbbell: a dark bar (~0.12 cell wide) from circle centre to circle centre, and a filled
  black circle (~0.32 cell radius) at each end, drawn over the cells; numbers stay readable
  (drawn above, with a white halo when a circle sits on them).
- × marks in gray.
- Not a picture puzzle.

### Progress calculation

`(rooms holding exactly two circles / rooms) * 100`.

## Puzzle Editor

### Interactions

Country Road's room editor (`DumbbellEditor` wraps `CountryRoadEditor` with Dumbbell's
checks and dashed lines): click a cell edge to toggle a wall, click a cell and type a number
(Delete clears it); add / remove a row at the bottom and a column at the right. Rooms may be
odd shapes mid-edit; problems are listed, never auto-fixed.

### Format problems (hard block, also in the API's `semanticChecks`)

- `cells` isn't rectangular, or the wall grids don't fit it.
- A wall that dead-ends inside a room (Country Road's `checkRoomWalls`).
- Two numbers in one room.

### Misread warnings (overridable)

- A number smaller than 3 (no dumbbell is that short).
- A number longer than the board's longer side.
- A room with no two cells in one row or column at least 2 apart: it can never hold a
  dumbbell's two ends. (A small room is otherwise fine: the bar may leave it.)

## Puzzle Parser

`parsers/src/puzzle_parsers/dumbbell/`, Country Road's pipeline on a dashed grid:

1. **Board:** `rectify_board` (flattened). Every photo shows parts of neighbouring boards
   and sample 1 the example and its answer; on all four the border finder already picks the
   right board, 8x8 or 10x10.
2. **Grid:** `find_grid_lines`, which reads the dashed lines (checked on all four samples).
3. **Walls:** the shared `classify_border_thickness`.
4. **Numbers:** EasyOCR through `cell_ocr.read_grid_clues` (`allow_multi_digits=True`); the
   type id goes in `_OCR_TYPES`. A room with two numbers is a misread.
5. Pinned at full size and 2000px in `tests/test_dumbbell_parser.py`, with `read_grid_clues`
   replaced by a spy returning the canon's numbers, as Country Road's tests do: the board,
   grid and walls are checked for real, the numbers' path into the canon too. EasyOCR wasn't
   installed where the parser was written, so its live reads of these photos are unchecked.

## Android

### Player

`DumbbellEngine` ports the extractor, progress and validation (same user-value keys).
`DumbbellBoard` on `ZoomableBoard`: `onDrawStart` / `onDrawTo` / `onDrawEnd` place a dumbbell
along the drag's axis (previewed while dragging), a tap on a covered cell removes its
dumbbell, a tap elsewhere toggles ×. With Errors on it shows the same errors as the web.

### Admin authoring

`DumbbellAuthoring` / `DumbbellEditor`, modelled on Country Road's (room walls + numbers): tap
a cell to type its number, switch to Walls to tap an edge; rows and columns added or removed
at any edge. `formatProblems` / `problems` port the web lists. `DumbbellMiniBoard` for the
batch tile (rooms and numbers, red frame on problems). Listed in `AuthoringType` as incubating,
`jp_label` ダンベル.

### Thumbnail

None (not a picture puzzle).

## Solver

`player/solver/src/plugins/dumbbell` proves uniqueness at create/edit (the auto-solve
gate) and stores the dumbbells for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per dumbbell a room could have; one per room, no cell under two, no two circles
  side by side.
- As of 2026-12-28 no board is in production; the 4 printed ones are all unique and settle in a
  few ms.

# Misc

## Coordinate convention

- Cells `[row][col]`, row 0 at the top, col 0 at the left.
- Player values:
  - `"d:r1,c1,r2,c2"` → `1`: a dumbbell from `(r1, c1)` to `(r2, c2)`, ends in row-major
    order.
  - `"x:r,c"` → `1`: a × mark.
- Answer `{ dumbbells, marks }` as above.
