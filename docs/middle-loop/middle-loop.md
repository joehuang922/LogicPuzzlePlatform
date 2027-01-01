# Middle Loop (ミッドループ)

**Puzzle Type ID:** 76

Printed as ミッドループ / MID-LOOP; first appeared in Nikoli 162 (March 2018).

## Question structure description

A rectangular grid of dashed thin lines with a solid outer border and no rooms. Black dots sit
at the centre of a cell or on the line between two cells, at its middle. They are never on a
grid corner or on the border.

### Canonical JSON structure

The example on the rules page ([rules.jpg](rules.jpg)):

```json
{
  "width": 7,
  "height": 7,
  "dots": [
    {"dr": 1, "dc": 2}, {"dr": 1, "dc": 11}, {"dr": 4, "dc": 5}, {"dr": 5, "dc": 1},
    {"dr": 5, "dc": 9}, {"dr": 7, "dc": 4}, {"dr": 7, "dc": 8}, {"dr": 7, "dc": 13},
    {"dr": 8, "dc": 7}, {"dr": 8, "dc": 9}, {"dr": 9, "dc": 6}, {"dr": 10, "dc": 5},
    {"dr": 11, "dc": 6}, {"dr": 11, "dc": 10}, {"dr": 13, "dc": 4}, {"dr": 13, "dc": 11}
  ]
}
```

- `width`, `height`: cells across and down.
- `dots`: each dot in doubled coordinates, as Tentaishow and Kuralin: cell `(r, c)` has its
  centre at `dr = 2r + 1`, `dc = 2c + 1`. An even `dr` is the line between two rows, an even
  `dc` the line between two columns. At least one of the two is odd.

### Sample images

- [board-middle-loop-1.jpg](board-middle-loop-1.jpg): puzzle 1 (10x10, 34 dots), with parts of
  the example above it and the left edge of puzzle 2.
- [board-middle-loop-2.jpg](board-middle-loop-2.jpg): puzzle 2 (10x10, 19 dots), with parts of
  the example's boards and of puzzles 1 and 3.
- [board-middle-loop-3.jpg](board-middle-loop-3.jpg): puzzle 3 (10x10, 22 dots), with the right
  edge of puzzle 2.
- [rules.jpg](rules.jpg): the rule text and the 7x7 example, with its answer.

Dots located on the photos and solved with CP-SAT under the rules below, puzzles 1, 2 and 3 and
the example each have exactly one answer; the example's is the printed one.

## Answer structure description

The loop as horizontal and vertical segments between neighbouring cell centres, as Masyu, plus
the player's own marks.

### Canonical JSON structure

Answer to the example:

```json
{
  "edges": {
    "h": [
      [1, 0, 1, 0, 1, 1],
      [0, 0, 0, 0, 1, 0],
      [0, 0, 0, 1, 1, 0],
      [0, 1, 0, 1, 0, 0],
      [1, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0],
      [1, 1, 1, 0, 1, 1]
    ],
    "v": [
      [1, 1, 1, 1, 1, 0, 1],
      [1, 1, 1, 1, 0, 1, 1],
      [1, 1, 1, 0, 0, 0, 1],
      [1, 0, 0, 1, 1, 0, 1],
      [0, 1, 1, 0, 0, 1, 1],
      [1, 0, 0, 1, 1, 0, 1]
    ]
  }
}
```

- `edges.h`: `height x (width - 1)`, `1` = a segment between `(r, c)` and `(r, c + 1)`.
- `edges.v`: `(height - 1) x width`, `1` = a segment between `(r, c)` and `(r + 1, c)`.
- `marks` (optional): `height x width`, `0` none, `1` = × (the loop doesn't come here), `2` = •
  (it does). Solving aids; never needed.

## Rules

1. Draw lines through some of the cells to make one single loop.
2. Lines run horizontally and vertically through cell centres. They may not cross or branch.
3. The loop passes through every black dot, and each dot is exactly the midpoint of the
   straight part of the line it lies on: from the dot, the line runs equally far both ways
   before it turns.

So the line never turns on a dot, and no straight part holds two dots. Straight parts without
a dot are fine, and so are cells the loop doesn't visit.

### Success finishing criteria

The segments form one closed loop without branches, and every dot is the midpoint of a straight
part of it. Marks are ignored.

## Puzzle Player

### Interactions

- **Drag to draw/erase**, as Masyu: press on a cell and drag through neighbouring cells. If the
  first segment crossed was already drawn the drag erases, otherwise it draws.
- **Tap** a cell (no drag) to cycle its mark, as Country Road and Yajilix: none → × → • → none;
  right-click cycles backwards on the web.
- **Errors: On** (`liveValidate`), in red:
  - a dot that can't be a midpoint any more: the line turns on it, or its straight part has
    ended on one side (at a turn, the border or a ×) nearer than the line already reaches on
    the other side;
  - a cell with 3 or more segments;
  - a closed loop that leaves out a dot or another drawn segment.
- Rules live in `middleLoopRules.ts` with `middleLoopRules.test.ts`; the Android engine ports
  the same functions.

### Appearance

- Dashed thin grid lines and a solid outer border, as printed. Black dots about 0.36 of a cell
  across.
- The loop is a thick stroke between cell centres in the player's chosen line style, over the
  dots. Marks are gray, under the loop.

### Progress calculation

`(dots that are midpoints / all dots) * 100`, as Masyu counts its circles. A dot counts once the
straight part through it is equally long both ways and turns at both ends.

## Puzzle Editor

### Interactions

- Click near a cell centre or the middle of a line between two cells to add a dot; click it
  again to remove it. Clicks snap to the nearest of these places, never to a corner or the
  border.
- `+` / `−` buttons add or remove the bottom row and the right column. Dots that no longer fit
  are dropped.

### Format problems (hard block, also in the API's `semanticChecks`)

- A dot on the border, off the board or on a grid corner.
- Two dots in one place.

### Misread warnings (overridable)

- No dots.

## Puzzle Parser

`parsers/src/puzzle_parsers/middle_loop/`. No OCR and no Gemini.

- **Board and grid:** `rectify_board` (which flattens), then the dashed grid lines. Every photo
  also shows parts of neighbouring boards; the border finder must take the whole one.
- **Dots:** solid black discs about a third of a cell across. Each possible place (cell centres
  and line middles) is tested for brightness against the paper around it (`ring_probe.fill_ratio`).
  On the samples a dot is at most 0.28 and every other place at least 0.88; the cut is 0.5.
- **Tests:** the three boards pinned at full size, 2000px and 1200px.

## Solver

`player/solver/src/plugins/middle-loop/`, a SAT plugin.

- A variable per segment; each cell has none or two. "The line runs straight from this cell for
  more than k segments" comes from L-Ring (`armLengths`), and a dot is a midpoint when that
  holds for the same k on both sides of it.
- One loop is enforced lazily: when the dots are on several loops, each of those must be left
  by the line, and the board is solved again. Loops without a dot are dropped.
- Checked against brute force on 3,000 random boards up to 4x5, and it gives the CP-SAT answers
  of the three samples and the printed answer of the example.
- Speed: about 5 ms on each 10x10 sample, 17 ms at most over 60 variable orders each.

## Android port

- **Player:** `MiddleLoopEngine` and `MiddleLoopBoard` on `ZoomableBoard`, with Country Road's
  drag for the loop, taps through `vm::tapShadeCell` for the marks (`ShadeMarkEngine`, × as
  "shaded", • as "marked"), and `liveValidate` from the ported rules.
- **Admin review editor** (`MiddleLoopAuthoring`, `MiddleLoopEditor`): tap near a place to add
  or remove a dot, add or remove a row or column at any edge, problems list. As Kuralin, a
  miscounted grid shifts every dot, so there is no deleting of a middle line.
  `MiddleLoopMiniBoard` for the batch tile.
- Not a picture puzzle, not incubating.

# Misc

## Coordinate convention

- Cells are `(row, col)`, zero-based; dots use doubled coordinates as above.
- Player values, row first: `"h:row,col"` / `"v:row,col"` → `1` a segment, `"m:row,col"` → `1`
  × / `2` •.
