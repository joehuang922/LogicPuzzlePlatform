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

Every interior line of the solution, given lines included, in the question's `grids`
shape. (This is the example's answer.)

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

- Click an interior edge to toggle a line on or off. Given lines are drawn in the same
  ink and take no input.
- Lines are drawn thick and solid; undrawn edges stay dashed. The border is thick.
  Dots are filled black discs on their grid points, drawn over the lines.
- **Errors On** (`liveValidate`):
  - a dot with more than 3 lines (border included) is ringed red;
  - a closed block that is a rectangle or has a 2x2 square is tinted red;
  - a line with the same block on both sides (a dead end) is drawn red.
- Android: a tap snaps to the nearest interior grid line and toggles it (Double Choco's
  wall tap); two fingers pan and zoom. Same `"h:r,c"` / `"v:r,c"` keys and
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

`parsers/src/puzzle_parsers/dot_plate/`.

- The board is found with `grid_utils.rectify_board` (so flattened). The interior lines
  are dashed, so they're found with `auto_detect_grid_lines`.
- **Dots:** a filled dark disc centred on a grid point, larger than the line width.
  Border dots straddle the border, so each point is probed with a disc a bit wider
  than the thick border and counted when nearly all of it is ink.
- **Given lines** are solid, thick strokes on dashed lines: read as walls with
  `grid_utils.classify_border_thickness`. A dot at an edge's end mustn't make the edge
  read as a wall, so the dot discs are blanked before the walls are read.
- No numbers, so no OCR.
- Sample pages show parts of neighbouring puzzles (puzzle 3's top, a grid on the left).

# Android port

- **Player:** Double Choco's wall tap on a `ZoomableBoard`, same look and Errors On as
  web. Given lines don't toggle.
- **Admin review editor:** two mode chips. In Dots, tap a grid point (`onTapPrecise`) to
  toggle a dot. In Lines, tap an edge to toggle a given line. Add / remove a row or
  column at the bottom / right. Problems list matches the web editor's.
- No thumbnail: not a picture puzzle.

# Misc

## Coordinate convention

Player values are keyed `"h:r,c"` and `"v:r,c"` (as Double Choco), `1` = line drawn,
given lines included in the answer. Grid points are `(r, c)` with `0 <= r <= rows`,
`0 <= c <= cols`; row 0 is the top border. Cells are zero-based, row 0 at the top.
