# Nikuzuke (にくづけ)

**Puzzle Type ID:** 54

Incubating: a reader-submitted new type from one magazine issue (the page calls the
name a tentative title, 仮題), with an example and two puzzles.

## Question structure description

A rectangular grid with a solid outer border and dashed inner lines (no rooms). Some cells
hold a number clue. Thick **gray lines** (*skeletons*, 骨格) run through some cells: each
skeleton is a polyline from cell centre to cell centre, stepping to any of the 8
neighbouring cells. A diagonal step passes through the corner shared by four cells; two
diagonal steps of different skeletons may cross at that corner (an X), and a skeleton may
run over a clue's digits.

### Canonical JSON structure

The example ([example.jpg](example.jpg)):

```json
{
  "cells": [
    [2, 0, 0, 0],
    [0, 3, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 7, 4]
  ],
  "skeletons": [
    [[0, 1], [1, 2], [2, 3]],
    [[0, 3], [1, 3], [2, 2]],
    [[1, 1], [2, 0]],
    [[3, 0], [3, 1]]
  ]
}
```

- `cells`: `height x width` integers. `0` = no clue, `n > 0` = the clue `n`.
- `skeletons`: a list of skeletons, each a path of at least two `[row, col]` cells; each
  cell is one of the 8 neighbours of the one before. The *segments* are the steps between
  consecutive cells.
  - A segment may appear only once in the whole list (in either direction).
  - Paths of different skeletons may share a cell: then they are one skeleton for the
    rules (a skeleton is a connected group of segments; a path is how it is written down).
  - Two diagonal segments through the same corner (`[r,c]-[r+1,c+1]` and
    `[r,c+1]-[r+1,c]`) *cross*. Crossings are not stored: they follow from the paths.
  - The editor and the parser write a skeleton as few paths as possible, each starting at
    the reading-order first cell of an odd-degree end.

### Sample images

- [board-nikuzuke-1.jpg](board-nikuzuke-1.jpg): puzzle 1 (8x8) whole, the example and its
  answer above it, puzzle 2's top rows cut off below.
- [board-nikuzuke-2.jpg](board-nikuzuke-2.jpg): puzzle 2 (8x8) whole, puzzle 1's lower rows
  above it (its top hidden by a thumb), the neighbouring page's edge on the left.
- [example.jpg](example.jpg): rule 4 with the example and its answer (4x4) and puzzle 1's
  top rows.
- [rule.jpg](rule.jpg): rules 1-3.

Puzzles 1 and 2 (`board-nikuzuke-1/2.canon.json`) and the example (`example.canon.json`)
are pinned as canons. Under the rules below
each has exactly one solution (`<sample>.solution.json`), proved with CP-SAT over cells:
each cell takes one clue's block, a block is connected through orthogonal neighbours and
skeleton segments (a parent tree rooted at its clue), sizes are exact, a skeleton's cells
share a block, and the cells of two crossing segments don't.

## Answer structure description

The thick borders, as Double Choco.

### Canonical JSON structure

Answer to the example:

```json
{
  "grids": {
    "h": [[0, 1, 1, 0], [1, 0, 1, 1], [1, 1, 0, 0]],
    "v": [[1, 1, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]
  }
}
```

- `grids.h`: `(height-1) x width`. `1` = a border between `(r,c)` and `(r+1,c)`.
- `grids.v`: `height x (width-1)`. `1` = a border between `(r,c)` and `(r,c+1)`.

## Rules

1. Draw borders along the dashed lines to divide the board into blocks.
2. Every block holds exactly one number, and the number is the block's size in cells.
3. All the cells one skeleton passes through belong to the same block, even when they are
   not orthogonally connected. A skeleton passing only through a cell's corner does not
   pass through that cell.
4. Crossing skeletons pass over each other (a flyover) and go on to the opposite cell.
   Two skeletons that cross must not be in the same block.

So a block is a group of cells connected through orthogonal neighbours with no border
between them **and** through skeleton segments: the cells `(1,2)`, `(2,3)` of a diagonal
segment are in one block whatever borders surround them.

### Success finishing criteria

With blocks as the connected groups above (orthogonal neighbours not split by a border, or
joined by a skeleton segment): every block holds exactly one clue and has that many cells,
no block holds both segments of a crossing, and every drawn border separates two different
blocks (no stray border inside a block, none across an orthogonal skeleton segment).

## Puzzle Player

### Interactions

- **Click** an inner edge (a dashed line between two cells) to toggle a thick border, as
  Double Choco. No drag.
- Look: dashed thin grid lines, black thick borders and outer frame, skeletons drawn as
  thick mid-gray (`#9a9a9a`) lines from centre to centre (about a fifth of a cell wide,
  square ends, so an X shows as two crossing bars) under the black clue digits.
- **Errors: On** (`liveValidate`): a *settled* block — one holding at most one clue, so no
  more borders can fix it — is tinted red when it has no clue, its size is not its clue,
  it holds both segments of a crossing, or a drawn border lies inside it. Blocks with two
  or more clues aren't judged (borders still to come may split them).
- Rules live in `nikuzukeRules.ts` with `nikuzukeRules.test.ts` (blocks, crossings,
  errors, completion, progress); the Android engine ports the same functions.

### Progress calculation

`(cells in valid blocks / all cells) * 100`, as Double Choco: a block is valid when it
holds exactly one clue, has that many cells, holds no crossing and no border inside it.
The undrawn board is one block with every clue and scores 0.

## Puzzle Editor

### Interactions

- **Click** a cell to select it, then type its clue (a positive number; empty or `0`
  clears it).
- **Drag** from a cell centre to one of its 8 neighbours to toggle a skeleton segment
  between them; keep dragging to chain segments. A cell is entered only near its centre,
  so a diagonal move through a corner reaches the diagonal cell, not an orthogonal one.
  Drawing the second diagonal through a corner makes a crossing.
- Rows / Cols inputs resize the grid (clues and segments that still fit are kept).
- The editor holds segments and writes them as paths (see the canon).

### Format problems (hard block, also in the API's `semanticChecks`)

- A ragged grid, or a skeleton cell off the board.
- A skeleton step to a cell that isn't one of the 8 neighbours (or to the same cell), or
  a path of fewer than two cells.
- The same segment drawn twice.
- A skeleton that crosses itself (both segments of a crossing in one skeleton).
- A skeleton holding two or more clues.

(Each makes the puzzle unsolvable or the canon meaningless. The editor marks the cells.)

### Misread warnings (overridable)

- No clues.
- The clues don't add up to the number of cells.
- A clue smaller than the number of cells its skeleton passes through.

## Puzzle Parser

`parsers/src/puzzle_parsers/nikuzuke/`.

- **Board and grid:** `rectify_board` (which flattens) → `find_grid_lines` (it handles
  the dashed inner lines, as Shikaku). Each photo holds more than one board (the example,
  its answer and cut-off neighbours); the border finder takes the one whole big board.
- **Skeletons** (`find_segments`): for each pair of 8-neighbouring cells, sample the
  blurred board at 12 points along the centre-to-centre segment, at 0.15-0.4 and 0.6-0.85
  of the way (clear of the centres, where a skeleton may end, and of the middle, where an
  orthogonal step crosses a dashed line and a diagonal one the corner). The segment is
  present when every sample is darker than 40% of the way from paper to ink: a skeleton
  covers the whole segment, a digit or a dash a few samples at most. On both photos every
  true segment samples at most 135 gray and every other at least 254. Both diagonals of a
  corner found is a crossing. Segments become paths with `segments_to_paths`, the same
  walk as the editor's `segmentsToPaths`.
- **Clue OCR:** `cell_ocr.read_cells` on `crop_cell` crops, `allow_multi_digits=True`
  (12 occurs). A skeleton runs over some digits (puzzle 1's 10, puzzle 2's 8), and its
  dark rims and crossings read as ghost digits, so the crops come from a cleaned board
  (`remove_skeletons`): every pixel within 0.16 cell of a found segment is whitened,
  except black ink (30% of the way from ink to paper) of a component that lies mostly
  outside that band (a digit) and within 0.22 cell of the component's visible part. The
  type id is in `_OCR_TYPES`.
- Both puzzle photos read exactly their pinned canons at full size and at 2000px
  (`tests/test_nikuzuke_parser.py`: grid size and skeletons always; clues with EasyOCR
  installed). `example.canon.json` is a rules sample only: the photo is a page of small
  boards (the border finder takes the page).

## Android port

- **Player:** `NikuzukeEngine` (borders keyed `"h:r,c"` / `"v:r,c"` → `1`, answer
  `{grids: {h, v}}`, as web) and `NikuzukeBoard` on `ZoomableBoard`: a tap snaps to the
  nearest inner grid line and toggles the border there (the Double Choco / Tentaishow wall
  tap); two fingers pan / zoom. Same look as web, skeletons in the same gray,
  `liveValidate` from the ported rules.
- **Admin review editor** (`NikuzukeAuthoring`, `NikuzukeEditor`): mode chips
  *Clue* / *Skeleton*. Clue mode: tap a cell to select it and type its clue. Skeleton
  mode: drag from a cell centre to a neighbour (8 directions) to toggle a segment, as the
  web editor. Add / remove rows and columns at the edges (`GridEdgeControls`); problems
  list with the format problems and misread warnings above. `NikuzukeMiniBoard` for the
  batch tile (framed red with problems).
- Not a picture puzzle.

## Solver

`player/solver/src/plugins/nikuzuke` proves uniqueness at create/edit (the auto-solve
gate) and stores the borders for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per cell and clue: the cell is in that clue's block. A skeleton's cells are in
  one block, crossing skeletons in two.
- That a block is in one piece is enforced lazily: a clause is added when an answer has one
  in pieces.
- As of 2026-12-28 the 2 production boards are both unique and settle in under 1 s.

# Misc

## Coordinate convention

- Cells `cells[row][col]`, zero-based; skeleton points are `[row, col]`.
- Player values: `"h:r,c"` → `1` (border between `(r,c)` and `(r+1,c)`), `"v:r,c"` → `1`
  (between `(r,c)` and `(r,c+1)`); no border omitted. Answer `{ grids: { h, v } }`.
