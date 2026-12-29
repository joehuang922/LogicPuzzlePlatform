# Slalom

**Puzzle Type ID:** 10

## Question structure description

A rectangular grid of cells. Some cells are black walls. Dashed segments ("gates") run through cell centers. One cell contains a circled number (the start/end point of the trail), which equals the total gate count. Some gates have numbered annotations indicating the required crossing order.

### Canonical JSON structure

```json
{
  "cells": [
    [0, 1, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 1, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0],
    [1, 1, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 1, 0, 0, 1, 0],
    [0, 0, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 1, 1, 0, 1, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 1]
  ],
  "start": { "row": 0, "col": 0 },
  "gateCount": 8,
  "gates": [
    { "orientation": "v", "line": 3, "from": 0, "to": 1, "number": null },
    { "orientation": "v", "line": 3, "from": 3, "to": 4, "number": 2 },
    { "orientation": "h", "line": 4, "from": 2, "to": 4, "number": null },
    { "orientation": "v", "line": 7, "from": 0, "to": 1, "number": 3 },
    { "orientation": "v", "line": 5, "from": 4, "to": 6, "number": 5 },
    { "orientation": "v", "line": 5, "from": 7, "to": 7, "number": 5 },
    { "orientation": "h", "line": 6, "from": 3, "to": 4, "number": null },
    { "orientation": "v", "line": 1, "from": 7, "to": 7, "number": 7 }
  ]
}
```

- `cells`: rows x cols array. `0` = empty white cell, `1` = black wall.
- `start`: `{row, col}` of the circled number cell (start/end point of the trail).
- `gateCount`: total number of gates (equals the circled number).
- `gates`: array of gate objects. Gates are rendered through cell centers (not on grid edges).
  - `orientation`: `"h"` for horizontal gate (runs left-right through cell centers; trail crosses vertically) or `"v"` for vertical gate (runs top-bottom through cell centers; trail crosses horizontally).
  - `line`: which cell row/column the gate passes through. For vertical gates: the column index (0-based). For horizontal gates: the row index (0-based).
  - `from`, `to`: range of cells the gate occupies (inclusive). For vertical gates: row indices of cells. For horizontal gates: column indices of cells. A gate from cell 2 to cell 4 passes through 3 consecutive cells.
  - `number`: required crossing order (1-indexed), or `null` if unnumbered (order irrelevant).

### Sample images

- [board-slalom.jpg](slalom/board-slalom.jpg) — 10x10 easy board
- [board-slalom-medium.jpg](slalom/board-slalom-medium.jpg) — 17x17 medium board
- [board-slalom-vol194-3.jpg](slalom/board-slalom-vol194-3.jpg) — 10x10, mostly long vertical gates
- [board-slalom-vol194-4.jpg](slalom/board-slalom-vol194-4.jpg) — 10x10, long horizontal gates

## Answer structure description

The answer is a set of trail edges connecting adjacent cell centers, forming a closed loop.

### Canonical JSON structure

```json
{
  "trail": {
    "h": [
      [0, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0]
    ],
    "v": [
      [1, 0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 1, 0, 0, 0, 0, 0]
    ]
  }
}
```

- `trail.h`: rows x (cols-1) array. `1` = horizontal trail segment connecting cell (row, col) to cell (row, col+1). `0` = no trail.
- `trail.v`: (rows-1) x cols array. `1` = vertical trail segment connecting cell (row, col) to cell (row+1, col). `0` = no trail.

## Rules

1. Draw a single closed loop (trail) through cell centers.
2. The trail starts and ends at the circled number cell (the start cell).
3. The trail must pass through every gate exactly once, crossing perpendicularly.
4. The trail cannot touch itself (no cell is visited more than once, except the start cell which is visited exactly twice — as start and end).
5. The trail cannot run along a gate (must cross through it, not coincide with it).
6. The trail cannot pass through black wall cells.
7. Numbered gates must be crossed in the specified order: gate numbered N must be the Nth gate crossed. Since the loop has no fixed direction, either traversal direction is valid.
8. Unnumbered gates may be crossed in any order.

### Success finishing criteria

The trail forms a valid closed loop through the start cell AND crosses every gate exactly once perpendicularly AND numbered gate ordering constraints are satisfied in at least one traversal direction.

## Puzzle Player

### Interactions

- Drag between adjacent cells to draw trail segments. The trail is drawn as a solid line connecting cell centers.
- Click/tap an existing trail segment to erase it.
- Black wall cells cannot be entered.
- The start cell is highlighted (circled number displayed).
- Gates are rendered as dashed lines through cell centers.
- Numbered gates show their number adjacent to the gate with an arrow indicating which gate it labels. A wall capping two or more numbered gates stays blank, as in Nikoli's print; unnumbered gates don't count.

### Progress calculation

`(gates crossed by the current trail / total gate count) * 100`. A gate is considered crossed if any trail segment passes through it perpendicularly (i.e., a horizontal trail edge crosses a vertical gate, or a vertical trail edge crosses a horizontal gate, within the gate's span).

## Puzzle Editor

### Interactions

- Click a cell to toggle between empty (0) and black wall (1).
- Click the start cell position field or click a cell while in "set start" mode to place the circled number.
- Drag along a grid line between two walls/borders to create a gate (dashed line). The gate is valid only if both endpoints are walls or borders.
- Click an existing gate to select it, then assign a number (or leave unnumbered).
- Delete a gate by selecting it and pressing delete.
- JSON textarea is the source of truth; visual edits update it bidirectionally.
- Rows/Cols inputs allow resizing the grid.

## Puzzle Parser

- Detect the grid boundaries and cell size.
- Classify cells as black walls or empty using pixel intensity.
- Detect dashed line segments along grid lines (gates).
- Find the circled number cell (start point).
- Read numbers and arrows in cells adjacent to gates to determine gate ordering.
- Challenging: distinguishing dashed gate lines from grid lines; reading arrow directions; handling gates that span multiple cells.

## Solver

`player/solver/src/plugins/slalom` (type 10) proves uniqueness at create/edit (the auto-solve
gate) and stores the trail for the on-track check. It uses the SAT solver (`src/sat/`).

- Deduction first (`deduce.ts`), all of it necessary for every answer, repeated until nothing
  changes:
  - Lines: the start and one cell of each gate are visited; a visited cell with two segments
    left takes both; dead ends, a third segment at a cell and a gate's other cells are out; so
    is a segment that would close the loop before it has crossed every gate.
  - Gate counts: a cell can be reached with k gates crossed only if some walk from the start
    gets there with k, taking each numbered gate at its number, and can go on to finish.
  - Places: two gates never share one, and a place left to a single gate is that gate's.
- The SAT encoding (`sat.ts`) has a variable per segment left. For the order, the numbered
  gates cut the loop into legs, and each cell has a leg, the same all along the loop until it
  crosses a numbered gate. An unnumbered gate's leg matters, its place in the leg doesn't, so
  each leg just crosses the right number of them. A loop and its reverse are one answer.
- Inside and outside: the corners between the cells are coloured, a segment being on the loop
  when its two sides differ. Going round, the inside is on the same hand at every numbered
  gate, which ties gates at opposite ends of the board together. This made the open 45x31
  below possible.
- Each cell also has a tally of the unnumbered gates crossed in its leg so far, 0 at one
  numbered gate and the leg's number at the next. It stops stray loops from crossing gates.
  Without it, or without fixing it at both ends, some 17x17s with few numbers never finish.
- Cells that must have the same leg and tally share the variables: a gate's cells, a drawn
  line, and a corridor with one of its ends.
- Loops away from the start are cut out lazily.
- Some variable orders take many times as long as others, so a search that isn't done after 20
  conflicts per cell starts over in another order, with twice as many each time.
- As of 2026-12-29, over 20-40 variable orders each: 17x17s take under 0.05 s (0.13 s at
  worst), a 45x31 0.1 s, a printed 64x50 with 98 gates 0.4 s (0.6 s at worst), and an open
  45x31 with few corridors 0.8 s (5.7 s at worst). The encoding before this one counted all
  the gates crossed at each cell instead of legs. It took 2 s for the 64x50 and didn't settle
  the open 45x31 in 50 s.
- Tried without gain, on the open 45x31: ruling out 2x2 loops up front, "a cell in a leg has
  two neighbours in it", one gate per place within a leg, and the old counts with the
  colouring (7 s).

# Misc

## Coordinate convention

Player-entered values are keyed as `"h:row,col"` for horizontal trail edges and `"v:row,col"` for vertical trail edges. Values: `0` = empty, `1` = trail drawn. The coordinate refers to the edge starting at cell (row, col) going right (for h) or down (for v).
