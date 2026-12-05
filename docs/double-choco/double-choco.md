# Double Choco

**Puzzle Type ID:** 4

## Question structure description

A rectangular grid where each cell has a color (white or gray) and optionally a number clue. All internal grid lines are dashed (no pre-existing room boundaries). The player must draw thick borders to divide the grid into rooms.

### Canonical JSON structure

```json
{
  "cells": [
    [[0, 0], [0, 3], [1, 0], [1, 0], [0, 2], [1, 0]],
    [[0, 0], [1, 0], [1, 0], [0, 0], [0, 0], [1, 4]],
    [[1, 0], [1, 0], [0, 0], [0, 0], [1, 0], [1, 0]],
    [[0, 0], [0, 0], [1, 0], [1, 3], [0, 0], [0, 0]]
  ]
}
```

- `cells`: rows x cols array of `[color, number]` tuples.
  - `color`: `0` = white, `1` = gray.
  - `number`: `0` = no clue, `>0` = the number displayed in the cell.

### Sample images

- [board-double-choco.jpg](double-choco/board-double-choco.jpg) — small board
- [board-double-choco-medium.jpg](double-choco/board-double-choco-medium.jpg) — medium board
- [board-double-choco-giant.jpg](double-choco/board-double-choco-giant.jpg) — 50x64 magazine photo: halftone grey, curled corner

## Answer structure description

The answer is a set of thick border edges that divide the grid into rooms.

### Canonical JSON structure

```json
{
  "grids": {
    "h": [[0, 1, 0, 1, 0, 0], [1, 0, 0, 0, 1, 0], [0, 0, 1, 1, 0, 0]],
    "v": [[0, 1, 0, 0, 1], [1, 0, 0, 1, 0], [0, 0, 1, 0, 0], [0, 1, 0, 0, 1]]
  }
}
```

- `grids.h`: (rows-1) x cols array. `1` = thick horizontal edge placed between row r and row r+1.
- `grids.v`: rows x (cols-1) array. `1` = thick vertical edge placed between col c and col c+1.

## Rules

- Divide the grid into rooms by placing thick borders on internal edges.
- Each room must contain an equal number of white cells and gray cells.
- Within each room, the white cells must form a connected group and the gray cells must form a connected group.
- The shape formed by the white cells must be the same as the shape formed by the gray cells (allowing rotation and reflection).
- If a cell contains a number clue, it indicates the count of cells of that color in the room (e.g., a "3" in a white cell means the room has 3 white cells and 3 gray cells).
- Every thick border must separate two different rooms (no redundant borders within a single room).

### Success finishing criteria

At least one thick border exists AND all rules above are satisfied for every room in the partition.

## Puzzle Player

### Interactions

- Click an internal edge (horizontal or vertical border between two cells) to toggle it between thin (dashed) and thick (solid).
- Thick borders are drawn as solid bold lines; thin borders remain dashed.
- Cell colors (white/gray) and number clues are displayed as read-only.
- On Android a tap snaps to the nearest interior grid line and toggles the border there (the same wall tap as Tentaishow and Fillomino's wall mode); two fingers pan/zoom. Borders use the same `"h:r,c"`/`"v:r,c"` keys and `{grids: {h, v}}` answer as web, so saves sync both ways.

### Progress calculation

`(area of valid rooms / total cell count) * 100`. Rooms are determined by flood-filling cells connected by edges that have no thick border. A room is valid when it passes every per-room rule: equally many (and at least one) gray and white cells, the white cells connected and the gray cells connected, the two halves the same shape up to rotation/reflection, and every number clue in it equal to the per-color cell count. All cells in valid rooms count toward progress. The undivided board at the start is balanced but scores 0, since its colors are not two matching connected halves. Shared logic: `player/frontend/src/components/doubleChocoRules.ts` (web), `DoubleChocoEngine.validRooms` (Android).

## Puzzle Editor

### Interactions

- Left-click a cell to toggle its color between white (0) and gray (1).
- Right-click a cell to set its number via a prompt dialog.
- Rows/Cols displayed as read-only fields.
- "Create Empty Board" button available when JSON is invalid, to bootstrap a new board with specified dimensions.
- JSON textarea is the source of truth; visual edits update it bidirectionally.
- Legend: Colors: white=0, gray=1 | Numbers: 0=empty.

## Puzzle Parser

- Detects grid geometry and perspective-warps the board image.
- Classifies cell colors using adaptive Otsu thresholding on mean pixel intensities.
- Recognizes numbers in cells via EasyOCR or contour-based heuristic fallback.
- Validates that all cells are [color, number] pairs with color in {0, 1} and number >= 0.

## Solver

`player/solver/src/plugins/double-choco` proves uniqueness at create/edit (the auto-solve
gate) and stores the solution (the borders, as the answer's `{grids: {h, v}}`) for the
on-track check. It searches over rooms, not cells or edges:

- **Rooms.** A cell's candidate rooms are a connected half of its colour plus a congruent
  half (any of the 8 rotations / reflections) of the other colour touching it, every clue
  in either half equal to the half size. The halves grow in lockstep: for each symmetry
  and each possible image of the cell, a cell joins one half only together with its image
  in the other, so a shape with no mate is cut early (`model.ts`, `roomsOf`).
- **Lists.** Every clue cell keeps its list of rooms, enumerated once (capped at a
  million steps, so a big clue in a big one-colour area waits until the board around it
  fills in) and inherited by each child minus the rooms that overlap the placed one,
  through a cell-to-room index. A list with one room places it, an empty one is a
  contradiction. The first free cell in reading order gets a list too (of rooms after it),
  so unclued areas are covered.
- **Areas.** Every connected area of free cells must hold as many white as grey cells and
  at least N of each for a clue N in it; a room that would leave an unbalanced area next to
  it never enters a list.
- **Search** (`search.ts`): failed-room probing at every node (each clue cell with at most
  50 rooms tries each room and drops the ones that propagate to a contradiction), then
  each connected free area is solved on its own and the counts multiplied; inside one
  area, branch on the cell with the shortest list.

Verified against brute force (every partition into valid rooms) on 400 random boards of
up to 12 cells. The 13 production boards up to 16x16 are all unique: the 10x10s in under
0.1 s, the 16x16s in under 0.2 s except `39e618ef` (several 15 and 17 clues, about 1.4 s:
its clue cells hold up to 19,000 rooms each). The 50x64 magazine board (`195d2e83`) is
not settled: deduction and probing fill about two thirds of it and every small area
left solves at once, but one area of about 850 cells still runs past 10 minutes, so it
stays "unknown" (it may also hold a misread clue). The deadline is checked inside room
enumeration, probing and propagation, so the gate stops on time on such a board.

# Misc

## Coordinate convention

Player-entered values (transient) are keyed as `"h:row,col"` for horizontal edges and `"v:row,col"` for vertical edges. Value `1` = thick border placed. The persisted answer uses the structured `{grids: {h, v}}` format directly.
