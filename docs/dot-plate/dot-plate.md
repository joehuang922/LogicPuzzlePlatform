# Dot Plate (点プレート)

**Puzzle Type ID:** 59 (incubating: a reader-invented type, 仮題, from one magazine
appearance)

## Question structure description

A rectangular grid of **dashed** thin lines in a solid border. Black dots sit on some
grid points: on the border or inside the board, never on a corner. Some short solid
lines are already drawn on the dashed lines: these are given lines. The player draws
lines along the dashed lines to divide the board into blocks.

### Canonical JSON structure

The rule sheet's 4x4 example:

```json
{
  "dots": [
    [0, 0, 0, 1, 0],
    [1, 0, 0, 0, 0],
    [0, 0, 0, 0, 1],
    [0, 0, 1, 0, 0],
    [0, 1, 0, 0, 0]
  ],
  "grids": {
    "h": [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
    "v": [[0, 0, 0], [0, 0, 0], [0, 0, 1], [0, 0, 0]]
  }
}
```

- `dots`: `(rows+1) x (cols+1)` grid points. `dots[r][c] = 1` when a black dot sits on
  the point at the top-left corner of cell `(r, c)`. Row `rows` and column `cols` are
  the bottom and right border. The board's size comes from this grid.
- `grids.h`: `(rows-1) x cols`. `h[r][c] = 1` when a given line lies between cell
  `(r, c)` and cell `(r+1, c)`.
- `grids.v`: `rows x (cols-1)`. `v[r][c] = 1` when a given line lies between cell
  `(r, c)` and cell `(r, c+1)`.
- The border is always drawn and isn't stored.

### Sample images

- [rule.jpg](rule.jpg): the rules ①–④, the 4x4 example and its answer.
- [board-dot-plate-1.jpg](board-dot-plate-1.jpg): puzzle 1, 4x4, dots only.
- [board-dot-plate-2.jpg](board-dot-plate-2.jpg): puzzle 2, 6x6, five given lines, plus
  the top of puzzle 3 and the edge of another puzzle on the left.
- [board-dot-plate-3.jpg](board-dot-plate-3.jpg): puzzle 5, 6x6, two given lines.

## Answer structure description

```json
{
  "grids": {
    "h": [[1, 0, 1, 0], [0, 1, 0, 1], [0, 1, 1, 0]],
    "v": [[0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 0, 0]]
  }
}
```

Every interior edge in the question's `grids` shape: `1` = a line (given lines
included), `2` = a cross (the player's "no line here" mark, kept so it survives a
reload), `0` = empty. Only `1` counts when checking; `0` and `2` are both no line. (This
is the example's answer.)

## Rules

1. Draw lines along the dashed lines to divide the board into blocks.
2. No block may be a rectangle (a square counts as a rectangle). No block may contain a
   2x2 square of cells.
3. Exactly 3 lines leave every black dot, counting the border. So a dot on the border
   has exactly one line going into the board, and a dot inside the board has exactly
   three of its four lines. At a point without a dot any number of lines may meet.
4. Given lines can't be removed or moved. A line may not end inside a block: every line
   separates two different blocks.

### Success finishing criteria

Every given line is drawn, every dot has exactly 3 lines (border included), and every
drawn line has different blocks on its two sides. Every block is not a rectangle (its
cell count is less than its bounding box's area) and has no 2x2 square of its cells.

## Puzzle Player

### Interactions

- Click an interior edge to cycle it, as in Slitherlink: empty → line → cross → empty
  (right-click cycles backward). Given lines take no input.
- Given lines are thick solid ink (`#222`). The player's lines are thick solid grey
  (`#888`, the theme's muted role), so the givens stand out. Crosses are small light
  grey X marks on the edge, a "no line here" aid that counts as no line. Undrawn edges
  stay dashed; the border is thick ink. Dots are filled ink discs on their grid points,
  drawn over the lines.
- **Errors On** (`liveValidate`) marks only what more edges can't fix:
  - a dot with more than 3 lines, or too few edges left open (not crossed) to reach 3,
    is ringed red (the border counts as lines);
  - a block that can't be split any more (every edge inside it is crossed) and is a
    rectangle or holds a 2x2 square is tinted red, and so is any 2x2 square whose four
    inner edges are all crossed;
  - a line that dead-ends at a point whose other edges are all crossed is drawn red.
- Android: a tap snaps to the nearest interior edge and cycles it empty → line → cross
  (Slitherlink's edge tap); two fingers pan and zoom. Same `"h:r,c"` / `"v:r,c"` keys and
  `{grids: {h, v}}` answer as web.

### Progress calculation

`(cells in valid blocks / all cells) * 100`. Blocks are flood-filled across edges with
no line. A block is valid when it is not a rectangle, has no 2x2 square, and every line
on its boundary has another block on its far side. The undivided board is one
rectangle, so it scores 0.

## Puzzle Editor

### Interactions

- Click a grid point (border points included, corners excluded) to toggle a dot.
- Click an interior edge to toggle a given line.
- Add / remove a row at the bottom and a column at the right.
- Format problems (a hard block, also rejected by the API's `semanticChecks`), listed
  above the board and marked on it:
  - `dots` is ragged or smaller than 2x2 cells, or `grids` doesn't fit it;
  - a dot on a corner (it can only ever have 2 lines);
  - a dot with more than 3 given lines.
- Warnings (overridable): no dots.

## Puzzle Parser

`parsers/src/puzzle_parsers/dot_plate/` (no OCR, so not in `_OCR_TYPES`).

- The board is found with `grid_utils.rectify_board` (so flattened), and the dashed
  lines with the shared `find_grid_lines` (as Dumbbell). Everything else is read on the
  rectified board's ink mask (Otsu).
- **Given lines** aren't room walls: they end mid-board, so the shared wall classifier's
  dead-end repair would extend them, and they differ from the dashed lines by being
  unbroken, not thicker. An edge is a given line when ink covers at least 85% of its
  middle (22%–78% of its length, clear of dots at its ends). Dashed edges read 0.02–0.62
  on the samples, solid ones 1.0.
- **Dots inside the board:** the ink is eroded by a disc 0.11 cell wide (lines are at
  most ~0.06), and a point is a dot when enough ink survives within 0.08 cell of it.
- **Dots on the border** stick out of the board, and the warp can cut just inside the
  border (sample 1), leaving only a cap of the dot. The border's inner edge is found
  beside the point; just past it, along the border, a dot's ink runs 0.15–0.21 cell
  wide and anything else 0, so a run of 0.1 cell or more is a dot.
- Sample pages show parts of neighbouring puzzles (puzzle 3's top, a grid on the left);
  the border finder takes the complete board.
- The three samples are pinned in `tests/test_dot_plate_parser.py` at full size and at
  2000px. They and the rule example (`rule.canon.json`, transcribed by hand) each have
  exactly one solution (CP-SAT), saved as `*.solution.json`.

# Android port

- **Player:** `DotPlateEngine` ports `dotPlateRules.ts`; `DotPlateBoard` takes Double
  Choco's edge snap (`wallKeyAt`) with Slitherlink's cycle (empty → line → cross), same
  look and Errors On as web. Given lines don't change.
- **Admin review editor** (`DotPlateAuthoring`, `DotPlateEditor`): two mode chips. In
  Dots, tap a grid point (`onTapPrecise`) to toggle a dot. In Lines, tap an edge to toggle
  a given line. Add / remove a row or column on any side. The problems list matches the
  web editor's (format problems plus the "No dots" warning); problem points are ringed.
- No thumbnail: not a picture puzzle.

## Solver

`player/solver/src/plugins/dot-plate` proves uniqueness at create/edit (the auto-solve
gate) and stores the lines for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per line. Every point inside the board has two lines or more (no 2x2 square),
  and no strip one cell wide is a block (no rectangle).
- That a line parts two blocks is enforced lazily: a clause is added when an answer has one
  that ends inside a block.
- As of 2026-12-28 no board is in production; the 3 printed ones are all unique and settle in a
  few ms.

# Misc

## Coordinate convention

Player values are keyed `"h:r,c"` and `"v:r,c"` (as Slitherlink): `1` = line drawn,
`2` = cross; empty and given edges are omitted. The answer's grids hold the same values
for every interior edge, given lines as `1`. Grid points are `(r, c)` with `0 <= r <= rows`,
`0 <= c <= cols`; row 0 is the top border. Cells are zero-based, row 0 at the top.
