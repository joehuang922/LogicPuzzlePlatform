# Fillomino

**Puzzle Type ID:** 14

## Question structure description

A grid of cells separated by dashed lines. Some cells contain pre-filled number clues (positive integers). The player must fill all empty cells with numbers and draw borders between cells to divide the grid into rooms (polyominoes), such that each room of size N contains only the number N.

### Canonical JSON structure

```json
{
  "cells": [
    [5, 5, 5, 0, 7, 0, 0, 0, 0, 0],
    [3, 3, 4, 0, 0, 0, 0, 0, 0, 6],
    [6, 5, 0, 0, 0, 0, 2, 0, 0, 0],
    [7, 0, 0, 0, 4, 0, 0, 0, 0, 0],
    [0, 0, 0, 6, 0, 0, 0, 5, 0, 0],
    [6, 0, 0, 0, 0, 4, 0, 0, 0, 0],
    [0, 0, 0, 6, 0, 0, 0, 0, 0, 7],
    [0, 0, 4, 0, 0, 0, 3, 0, 6, 0],
    [3, 0, 0, 0, 3, 0, 2, 0, 1, 0],
    [0, 0, 0, 4, 0, 6, 0, 6, 0, 3]
  ]
}
```

- `cells`: rows x cols array of integers. `0` = empty (no clue), positive integer = number clue.

### Sample images

- [board-fillomino.png](fillomino/board-fillomino.png) — 10x10 board
- [board-fillomino-medium.png](fillomino/board-fillomino-medium.png) — larger board

## Answer structure description

The answer consists of the fully filled number grid and the edge borders defining room boundaries.

### Canonical JSON structure

```json
{
  "numbers": [
    [5, 5, 5, 7, 7, 7, 7, 7, 7, 7],
    [3, 3, 4, 4, 4, 4, 6, 6, 6, 6],
    [6, 5, 5, 5, 5, 2, 2, 6, 6, 6],
    [7, 7, 7, 7, 4, 4, 4, 4, 5, 5],
    [...]
  ],
  "edges": {
    "h": [[1, 0, 1, 0, ...], ...],
    "v": [[1, 0, 0, 1, ...], ...]
  }
}
```

- `numbers`: rows x cols array of positive integers. Every cell must be filled.
- `edges.h`: (rows-1) x cols array. `1` = internal horizontal border between row r and row r+1 at column c. `0` = no border (same room). Only internal edges — the board boundary is implicit.
- `edges.v`: rows x (cols-1) array. `1` = internal vertical border between col c and col c+1 at row r. `0` = no border (same room). Only internal edges — the board boundary is implicit.

## Rules

- Fill every empty cell with a positive integer.
- Draw borders along cell edges to divide the grid into rooms (polyominoes).
- Each room must be an orthogonally connected group of cells.
- Every cell in a room must contain the same number N, where N equals the number of cells in that room.
- Two rooms that share an edge (share a cell boundary) cannot contain the same number.
- The board boundary (outer perimeter) is always treated as connected borders — the player only draws internal borders. This is the same convention as Double Choco.

### Success finishing criteria

All cells are filled with a positive integer AND all internal borders are placed such that the resulting rooms satisfy: every room of size N contains only the digit N, and no two adjacent rooms share the same digit.

## Puzzle Player

### Interactions

- Click/tap a cell to select it. On mobile, a hidden input with `inputmode="numeric"` is focused to trigger the OS number keyboard. On desktop, the player types directly on the keyboard. Typing a number replaces the current cell value.
- Press Delete/Backspace to clear the selected cell.
- Click/tap an edge between two cells to toggle the border: no border → border drawn → no border.
- Pre-filled clue cells are displayed in a darker/bold style and cannot be edited.
- Borders are drawn as thick solid lines between cells. The default dashed grid lines remain visible where no border is drawn.
- The board boundary (outer perimeter) is always shown as thick solid lines and is not interactive — only internal edges are toggleable.

### Progress calculation

`(non-empty cells that were originally empty / total empty cells) * 100`. Only cells originally without a clue count — placing a number in an empty cell increments progress.

## Puzzle Editor

### Interactions

- Click a cell to select it, then type a number to set the clue value (0 to clear).
- Rows/Cols inputs allow resizing the grid (preserves existing values where possible).
- Cells with a clue get a light blue background highlight.
- JSON textarea is the source of truth; visual edits update it bidirectionally.

## Puzzle Parser

- Grid lines are dashed — uses `auto_detect_grid_lines` (auto-sweeps erode sizes for optimal detection).
- Detects the grid structure and determines dimensions from line spacing.
- Extracts cell ROIs from the center of each cell region.
- Uses LLM recognizer (Gemini) to classify each cell as empty or containing a positive integer (including multi-digit numbers like 11).
- Validates that all cell values are non-negative integers.

## Solver

`player/solver/src/plugins/fillomino` proves uniqueness at create/edit (the auto-solve
gate) and stores the solution (numbers, plus walls wherever the numbers change) for the
on-track check. The gate runs a SAT encoding (`sat.ts`, on `src/sat`): one variable per
undecided cell and number it can take; a connected group of v's smaller than v needs
another v beside it, and no v+1 connected cells all hold v. Groups up to 3 cells are
written out, the rest are added when a model breaks them. Numbers above the largest clue
share one "big" value (they only occur in clueless rooms, and giving each its own variables
was 5x the formula); an answer with a big room large enough to split is checked again with
the rest of the board filled in. The printed 50x40 proves unique in ~1 s and the library
36x20 in ~0.2 s, over 24 variable orders each; the native search below never settled the
50x40 in 40 s.

The native model still gives the gate its first round of deduction. It works on the numbers alone: a filling is an answer exactly when every
connected group of equal numbers has as many cells as its number (and the board is more
than one room). Each cell keeps the set of values it can still take (1..62): a group past
its number is a dead end, a full group bars its number from the cells around it, a cell
can't take a number that would merge groups past it, a group short of its number must
reach its size and takes its only way out, and a cell keeps a number only if enough
connected cells could take it (re-checked for every value after each removal: in a wide
open area the big values are what's left to rule out). Failed-literal probing runs at
construction and every search node, at each cell beside a fixed one: first the values of
its fixed neighbours as a set (if the cell can't take anything else, it takes one of
them), then each value up to 12 alone; trials re-check only the groups near the change.
The search grows a group short of its number at its way out with the fewest options
(join / don't join) rather than trying every size an open cell allows. The samples settle
with no search: 10x10 ~10ms, 17x17 ~0.1s, 37x23 ~0.5s, and the library puzzles 17x17
`359dd1cb` ~0.15s and 36x20 `82e83961` ~1.1s (one binary guess; times on a laptop, the API Lambda is a few times
slower). (The JSON
example under "Canonical JSON structure" misreads `board-fillomino.png`; the solver's
`fixtures.json` has the board as printed.)

# Misc

## Coordinate convention

Player-entered values are keyed as:
- `"c:col,row"` for cell number values. The value is the integer entered (or `0`/absent for empty).
- `"h:row,col"` for horizontal edges (border between row and row+1 at col). Value: `1` = border drawn, `0` = no border.
- `"v:row,col"` for vertical edges (border between col and col+1 at row). Value: `1` = border drawn, `0` = no border.
