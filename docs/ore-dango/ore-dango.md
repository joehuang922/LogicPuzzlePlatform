# Ore Dango (おれだんご)

**Puzzle Type ID:** 58 (incubating: a reader-invented type, 仮題, from one magazine
appearance)

## Question structure description

Circles sit on the points of an implicit square lattice, as in Hashi: no grid lines
and no border, and some lattice points are empty. Some circles hold a number.
Straight lines join circles into skewers (串): a skewer is a chain of circles joined by
lines, and a lone circle is a skewer too. A line runs across, down or at 45°. It may
skip empty lattice points to reach a farther circle, bend on an empty lattice point, and
cross another line without meeting it (an overpass). The player paints some circles black.

### Canonical JSON structure

Puzzle 1 (`board-ore-dango-1.jpg`, 4x4):

```json
{
  "circles": [
    [1, 1, 1, 1],
    [1, 1, 0, 1],
    [1, 1, 1, 0],
    [1, 1, 1, 1]
  ],
  "clues": [
    [2, 2, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [2, 1, -1, 0]
  ],
  "links": [
    [0, 0, 1, 0], [0, 1, 0, 2], [0, 2, 1, 3], [0, 3, 2, 1],
    [1, 1, 2, 0], [1, 3, 2, 2], [2, 0, 3, 0], [2, 1, 3, 1]
  ]
}
```

- `circles`: a `rows x cols` grid of `1` (a circle at this lattice point) or `0`
  (empty).
- `clues`: the same size. A circle's number (`0` or more), or `-1` for none. Only a
  circle can hold a number.
- `links`: the lines, each a straight `[r1, c1, r2, c2]`. The first end comes
  first in reading order, and the list is sorted. A line is horizontal, vertical or at
  45°, and passes no circle on its way (only empty points). An end is a circle, or an
  empty point where the line bends: exactly two entries end there. So R1C2 to R1C4 by way
  of the empty R2C3 is `[0, 1, 1, 2], [0, 3, 1, 2]`. A bend is no part of the skewer's
  count or order.
- The lattice spans the outermost circles: row 0, the last row, column 0 and the last
  column each hold at least one circle.

### Sample images

- [board-ore-dango-1.jpg](board-ore-dango-1.jpg): puzzle 1, 4x4, plus the top of
  puzzle 2.
- [board-ore-dango-2.jpg](board-ore-dango-2.jpg): puzzle 4, 7x7 with an almost empty
  middle row, plus the edge of a grid puzzle on the left.
- [board-ore-dango-3.jpg](board-ore-dango-3.jpg): puzzle 5, 10x10, plus the bottom of
  puzzle 4 above it and the top of puzzle 6 below. Puzzle 6 has long lines that skip
  empty points.
- [board-ore-dango-4.jpg](board-ore-dango-4.jpg): puzzle 7, 6x6, from a phone
  screenshot, with parts of its neighbours. The line from R1C2 to R1C4 bends on the empty point R2C3.
- [rule.jpg](rule.jpg): the rules ①–④, and the tops of the example and puzzle 1.

Their canons (`board-ore-dango-*.canon.json`) are pinned by the parser tests, and each
has exactly one solution (`*.solution.json`).

## Answer structure description

```json
{ "states": [[1, 1, 0, 1], [1, 1, 0, 2], [0, 0, 1, 0], [1, 2, 1, 0]] }
```

- `states`: `rows x cols`. `0` = unset (white), `1` = black, `2` = dot (the player's
  "white" mark). An empty lattice point is always `0`.

Only `1` counts when checking the answer. `0` and `2` are both white.

## Rules

1. Paint some circles black. A numbered circle may be painted too.
2. A chain of circles joined by straight lines is a skewer, and a single circle is a
   skewer too. Where two lines cross, each passes over the other and goes on to the
   circle on its far side.
3. A number gives how many circles of its skewer are black. A skewer without a number
   may have any number of black circles.
4. No three circles of the same colour may follow one another along any skewer, row or
   column. In a row or column, the circles count as consecutive even across empty
   lattice points.

### Success finishing criteria

Every numbered skewer has exactly its number of black circles. No skewer, row or
column has three black or three white circles in a row, counting rows and columns
across empty points.

## Puzzle Player

### Interactions

- Left-click a circle to cycle white → black → dot → white. Right-click cycles
  backward. Empty lattice points take no input.
- Circles are drawn as rings, and lines as straight strokes between their rims. A
  black circle is filled `#333` with its number in white. A dot is a small grey centre
  dot.
- **Errors On** (`liveValidate`) outlines in red:
  - a number whose skewer already has more black circles than the number, or has no
    white circle left to paint and doesn't reach it;
  - three black circles, or three dotted circles, in a row along a skewer, row or
    column.

### Progress calculation

`(circles painted black or dotted / all circles) * 100`.

## Puzzle Editor

### Interactions

- Click a lattice point to cycle: empty → circle → 0 → 1 → … → 9 → empty.
- Drag from one point to another along a row, a column or a 45° diagonal to add the
  line between them, or remove it if it's already there. A drag that isn't straight
  does nothing. To bend a line, drag to the empty point, then from there to the next
  circle.
- The width and height controls resize the lattice, keeping what still fits.
- Format problems (a hard block, also rejected by the API's `semanticChecks`) are
  listed above the board and marked on it:
  - `circles` and `clues` differ in size, or the grid is ragged;
  - a number on an empty point;
  - a line that leaves the board;
  - a line that stops at an empty point instead of going on to a circle;
  - a line that isn't straight (across, down or 45°), or has zero length;
  - a line through a circle;
  - the same line twice, or two lines overlapping along their length;
  - a circle or an empty point with more than two lines (a branching skewer);
  - a skewer that closes into a loop;
  - a skewer with two different numbers.
- Warnings (can be overridden):
  - there are no numbers;
  - a number larger than its skewer's circle count.

## Puzzle Parser

`parsers/src/puzzle_parsers/ore_dango/` (type id in `_OCR_TYPES`).

- The board has no border or grid lines, so it isn't rectified or flattened. It is
  found the way Hashi's is, circles first and the lattice fitted to them (Hashi's
  `_fit_lattice` and ring probe), with three differences:
  - **Circles** are found from their *interiors*: lines touch the rings, so a ring's
    outer contour isn't round, but the paper inside each ring is a round component of
    its own (a digit is a hole in it).
  - **Board.** Puzzles on one page sit close: in sample 1 the next puzzle starts 1.5
    pitches below the last row. Two circles chain into one board only when they are
    within ~2.3 pitches *and* their offset is a whole number of pitches both ways; the
    largest chain wins.
  - **Recovery** probes every empty lattice point inside the board for a ring inked
    all round, without Hashi's digit test (most circles are empty).
- **Lines:** from each circle, the first circle in each forward direction (right,
  down, down-right, down-left), skipping empty points. A line is there when the
  segment between the two rims is ink along at least 85% of its length.
- **Bends:** around each empty lattice point the eight directions are probed for ink. A
  line passing over inks two opposite arms; exactly two arms left without an opposite are
  a bend, and the lines are then traced to it as to a circle.
- **Numbers** are read inside each ring with EasyOCR through `cell_ocr.read_cells`
  (`allow_multi_digits=True`, `allow_zero=True`). Each crop is the ring's interior,
  with everything outside the interior's disc blanked to white, so neither the ring
  nor a line ending on it reaches the OCR.
- Sample pages also show parts of neighbouring puzzles: the example, puzzles 2, 4 and
  6, and a grid puzzle's edge. The pinned samples are puzzles 1, 4, 5 and 7. They match
  the photos at full size and at 2000px, and each solves uniquely (CP-SAT); the
  `*.solution.json` files hold the black circles.

# Android port

- **Player:** the shared shade/mark tap cycle. The engine implements
  `ShadeMarkEngine`, its `shadeGroup` is empty for empty lattice points, and the
  board's `onTapCell` goes to `vm::tapShadeCell`. The look and Errors On match the web
  board.
- **Admin review editor:** two mode chips.
  - In Circles, tap a point to cycle empty → circle → numbers → empty, and add or
    remove a row or column at the edges.
  - In Lines, drag from circle to circle to add or remove a line, by way of an empty point
    where it bends.
  - The problems list matches the web editor's format problems, plus the warnings.
- No thumbnail: this isn't a picture puzzle.

## Solver

`player/solver/src/plugins/ore-dango` proves uniqueness at create/edit (the auto-solve
gate) and stores the painted circles for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per circle; every rule is a count along a skewer, row or column.
- As of 2026-12-28 no board is in production; the 4 printed ones are all unique and settle in a
  few ms.

# Misc

## Coordinate convention

Player values are keyed `"col,row"`: `1` = black, `2` = dot, and unset circles are
omitted. Canon rows and columns are zero-based, with row 0 at the top.
