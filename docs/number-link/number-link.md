# Number Link

**Puzzle Type ID:** 17

## Question structure description

A rectangular grid of cells. Some cells contain a positive integer. Each integer value appears in **exactly two** cells (a pair of endpoints). All other cells are empty. The player draws a continuous path connecting each pair of matching numbers.

### Canonical JSON structure

```json
{
  "cells": [
    [1, 0, 5, 0, 0, 0, 0, 0, 0, 0],
    [2, 0, 0, 6, 0, 7, 0, 0, 0, 6],
    [0, 3, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 4, 0, 0, 0, 0, 1, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 8, 5],
    [0, 0, 0, 0, 2, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 4, 0, 0, 0],
    [0, 8, 0, 0, 0, 0, 0, 0, 0, 7],
    [0, 0, 0, 0, 0, 0, 0, 3, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  ]
}
```

- `cells`: rows x cols array of integers.
  - `0` = empty cell.
  - Any positive integer `n` = a numbered endpoint. Every distinct positive value must appear in exactly two cells.
  - There is **no upper limit** on clue values — a large board can use arbitrarily high numbers (e.g. 17+). Values need not be contiguous.

### Sample images

- [board-number-link.png](board-number-link.png) — 10x10 board (numbers 1–8)
- [board-number-link-medium.png](board-number-link-medium.png) — larger board (numbers 1–17)

## Answer structure description

The answer is a set of line segments (edges) between adjacent cell centers, stored as horizontal and vertical edge arrays. Each drawn path is a chain of these segments running from one numbered endpoint to its matching partner.

### Canonical JSON structure

```json
{
  "edges": {
    "h": [
      [0, 1, 1, 0, 0, 0, 0, 0, 0],
      ...
    ],
    "v": [
      [1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      ...
    ]
  }
}
```

- `edges.h`: rows x (cols-1) array. `1` = horizontal segment drawn between cell (row, col) and cell (row, col+1). `0` = no segment.
- `edges.v`: (rows-1) x cols array. `1` = vertical segment drawn between cell (row, col) and cell (row+1, col). `0` = no segment.

## Rules

- Connect each pair of matching numbers with a single continuous path.
- Paths run horizontally or vertically between adjacent cell centers (no diagonals).
- Paths may not cross or overlap one another — every cell is used by at most one path, and no two path segments share a cell.
- **Fill rule (Nikoli-strict):** every cell in the grid must be used by exactly one path. No cell may be left empty.
- A numbered endpoint cell has exactly one segment connected to it (it is the start/end of its path). A non-endpoint cell on a path has exactly two segments connected to it (the path passes straight through or turns).
- Paths may not branch — no cell may have three or more segments.

### Success finishing criteria

Every pair of matching numbers is connected by exactly one continuous non-branching path AND no two paths cross or share a cell AND every cell in the grid is used by exactly one path (fully filled).

## Puzzle Player

### Interactions

- **Drag to draw/erase**: Press on a numbered endpoint cell or on any cell already part of a drawn path, then drag into an adjacent cell to extend the path segment by segment. Releasing ends the stroke.
  - Starting a drag from a numbered endpoint (or the free end of an existing path) grows that path.
  - Dragging back onto the previous cell of the current stroke retracts (erases) the last segment.
  - Extending a path into a cell already occupied by another path is blocked (paths cannot cross); extending onto the current path's own earlier cell is blocked (no self-loops).
- Path segments render as thick lines connecting cell centers. All paths use a single uniform color (per-pair coloring may be added later).
- Numbered endpoints render as the digit inside a rounded token at the cell center.
- Tapping (a click with no drag) on a filled path cell that is not an endpoint clears the segments touching that cell, allowing quick correction.

### Progress calculation

`(cells used by at least one path segment / total cell count) * 100`. A cell counts as "filled" once it has any adjacent drawn segment (an endpoint with one segment, or a through/turn cell with two). Numbered endpoint cells with no drawn segment yet do not count. Reaches 100% only when every cell is touched by a path.

## Puzzle Editor

### Interactions

- Click a cell to increment its number: `0` (empty) → `1` → `2` → … (no upper limit; keeps counting up).
- Shift-click (or right-click) a cell to decrement, for quick correction (down to `0`).
- Rows/Cols shown as read-only fields (determined by the JSON).
- The editor highlights validation state: each distinct positive value should appear exactly twice. Values appearing once or more than twice are flagged so the author can fix them before saving.
- JSON textarea is the source of truth; visual edits update it bidirectionally.

## Puzzle Parser

- Detects the grid. The sample images use **dashed/dotted grid lines**, so the parser uses `auto_detect_grid_lines` (auto-sweeps erode sizes to find the faint dashed rulings) rather than `detect_grid_lines`.
- Uses an OCR/LLM digit recognizer to read the printed number in each cell; empty cells map to `0`. Multi-digit numbers (10–17 in the larger sample) must be read as a single integer, not split across columns.
- Validates dimensions and that every distinct positive value appears exactly twice.

## Solver

`player/solver/src/plugins/number-link/` (type 17, gate only, no hints yet).

- **Native model** (`model.ts`): edge variables and a colour set per cell (which pairs'
  path may pass through it). Degree (an endpoint has one line, every other cell two,
  as the board is full); an ON edge makes its cells' colours equal, an edge between
  cells with no colour in common is OFF; no edge may close a loop (the shared `Paths`
  tracking); and per pair, a colour stays only on cells of some *simple* path between
  its ends: the cells in the biconnected block of an added s-t edge. That last rule is
  what kills dead pockets (cells behind a one-cell neck with no number inside). The
  usual "unique puzzle" shortcuts (no U-turns, no 2x2 of one path) are not used: they
  assume what the gate has to prove.
- That alone doesn't scale: on a typical 10x10 it decides under 4% of the edges before
  guessing, then backtracking re-explores the same dead ends (49k nodes on one board).
  Measured on the production set with a 20 s cap, 5 of 22 10x10s and all 13 15x15s
  timed out.
- **The gate** (`sat.ts`, via `SolverPlugin.classify`): the native model's root
  deductions, then a SAT encoding solved by the shared CDCL solver (`src/sat/`). One
  variable per undecided edge and per (cell, possible colour); exactly one colour per
  cell; the degree rule as exactly-k clauses; an ON edge equates colours; each ON edge
  is one of two arcs, and a path leaves its first end, enters its second and goes in
  once and out once everywhere else. Direction is implied by the rest, but stating it
  gives the solver structure to learn from (CaDiCaL on the hardest board: 38 s without,
  5 s with). Numbering the cells along each path (as the CP-SAT model does, in SAT form)
  made the formula 10x bigger and helped only one board, so it isn't used. Stray loops
  are cut lazily ("some edge leaving this loop's cells is ON", true in every solution,
  as those cells' paths reach endpoints outside); none were needed on the production
  set. Uniqueness: block the found answer's ON edges and solve again.
- **Swaps** (`swaps.ts`, 2026-12-26). Many answers and near-answers differ only by local
  swaps: toggling a short loop of edges that are ON and OFF by turns (a path hands its
  two-cell bump to the path beside it). The search met the same dead ends once per
  combination. The answers are put in a fixed order, every swap that goes down in it is
  forbidden by a clause (53 patterns, loops up to 12 edges, plus one for a path running
  the same way along two sides of a unit square). At least one answer survives if there
  is any, but the surviving one being alone doesn't make the board unique: the gate also
  checks that no swap leads into it (`swapsInto`; without that check about a third of
  random small boards got a wrong verdict).
- **Touching answers last.** Printed answers have no path running beside itself. The
  rules allow it, so the gate can't assume it, but it looks for answers without it first
  (as SAT assumptions) and then for one with it. A second answer without touching settles
  a misread board as `multiple` within seconds even at 25x25.
- `solution_repr` is `{ edges: { h, v } }`, which drives the on-track check on web and
  Android (a drawn segment must be in it; a cleared one says nothing).

**Results on the 45 production boards** (single thread), checked against an independent
CP-SAT model (directed arcs with a position counter along each path; its solutions are in
`fixtures.json`): every board is unique and every answer matches. Over the solver seeds
tried, 11 of the 13 15x15s take 0.3-4 s nearly always and the other two 4 s to over 7 s;
the run time of one board varies about 2x with the seed. Before swaps, in the same 7 s
cap, 4 of 13 timed out. Production's Lambda (one vCPU) runs this solver about 5x slower,
so the 15 s create budget there is about 3 s here. A board over that budget is rejected
with the "Override solver timeout" option; saved that way it is stored as `unknown` and
retried in the background with a 300 s budget (`settleLater.ts`).
`SLOW=1 npx vitest run src/plugins/number-link` runs the 15x15s in the tests.

**The printed 25x25 giants** (21-37 pairs, `giants.json`) are still the limit. On all five
the gate finds an answer without touching, and shows it is the only such answer, in 1-8 s.
Ruling out touching answers is the hard part: one board (37 pairs) is proven unique in
19-45 s, depending on the seed, and the other four were still open after 4-7 minutes, so
they end as `unknown`. The two boards with 37 pairs used to hang the gate whatever its
budget: a signed `&` compared with an unsigned colour word never matched from the 32nd
pair on.

What was tried on the giants and not kept:

- More probing, one touch or U-turn at a time (2.8k of 3.3k candidates still open after
  90 s).
- Proving instead that no answer leaves cells empty (every touching answer could be
  shortened into one): much slower, also on 15x15s.
- A height per grid corner, stating the black/white balance of each top-left rectangle
  (true of every full board, and hard for clause learning to find): no gain on the proof.
- Loosening step by step. "No other answer without a U-turn (three sides of a unit
  square)" takes 0.3 s, so the ban was lifted row by row, reusing what was learnt. It got
  one board to its last row in 2 minutes, then stalled for 5.
- A row-by-row dynamic program: over 2.5 million states halfway down a 15x15.

# Misc

## Coordinate convention

`cells` is indexed `cells[row][col]` with row 0 at the top, col 0 at the left. Edge arrays follow the same convention: `edges.h[row][col]` is the segment between `(row, col)` and `(row, col+1)`; `edges.v[row][col]` is the segment between `(row, col)` and `(row+1, col)`. Player-entered path state is stored as edges keyed by these indices.
