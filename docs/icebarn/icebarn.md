# Icebarn (アイスバーン)

**Puzzle Type ID:** 79

Printed as アイスバーン; first appeared in Nikoli 108 (September 2004). The word is the German
"Eisbahn", an icy surface: the line slides straight across it.

## Question structure description

A rectangular grid of dashed thin lines with a solid border. Some cells are gray: **ice**. Gray
cells joined orthogonally are one ice area, outlined with a thick line (the outline follows from
the cells, so it isn't stored). Small **arrows** are printed across the line between two cells.
One **IN** tag and one **OUT** tag sit on the outer border.

### Canonical JSON structure

The 5x5 example on the rules page ([rules.jpg](rules.jpg)):

```json
{
  "cells": [
    [0, 1, 1, 0, 0],
    [0, 0, 0, 0, 1],
    [0, 1, 0, 1, 0],
    [1, 0, 0, 0, 0],
    [0, 0, 1, 1, 0]
  ],
  "arrows": {
    "h": [
      [0, 0, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ],
    "v": [
      [1, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 1, 0, 0, 0]
    ]
  },
  "in": { "side": "bottom", "index": 0 },
  "out": { "side": "right", "index": 3 }
}
```

- `cells`: rows x cols, `0` = white, `1` = ice.
- `arrows.h`: rows x (cols-1), the arrow between `(r, c)` and `(r, c+1)`: `0` none, `1` right,
  `2` left.
- `arrows.v`: (rows-1) x cols, the arrow between `(r, c)` and `(r+1, c)`: `0` none, `1` down,
  `2` up.
- `in`, `out`: where the line enters and leaves. `side` is `top`, `bottom`, `left` or `right`;
  `index` is the column (top, bottom) or the row (left, right), zero-based.

### Sample images

- [board-icebarn-1.jpg](board-icebarn-1.jpg): puzzle 1 (8x8, one big ice area, 4 arrows), IN on
  the left and OUT on the right, with the left edge of puzzle 2.
- [board-icebarn-2.jpg](board-icebarn-2.jpg): puzzle 2 (8x8, 6 ice areas, 12 arrows), IN and OUT
  on top, with puzzle 1's OUT tag at the left edge.
- [board-icebarn-3.jpg](board-icebarn-3.jpg): puzzle 3 (8x8, 11 ice areas, 7 arrows), IN and OUT
  on top, both on ice.
- [rules.jpg](rules.jpg): the rule text and the 5x5 example, half solved and solved.

Read by eye and solved with CP-SAT under the rules below, the three puzzles and the example each
have exactly one answer; the example's is the printed one.

## Answer structure description

The line's segments between neighbouring cell centres (as Masyu), plus the player's marks. The
stubs through the border at IN and OUT aren't stored. The direction isn't stored either: it
follows from IN.

### Canonical JSON structure

Answer to the example:

```json
{
  "edges": {
    "h": [
      [1, 1, 1, 1],
      [1, 1, 1, 0],
      [1, 1, 1, 1],
      [0, 1, 1, 0],
      [0, 1, 1, 1]
    ],
    "v": [
      [1, 0, 0, 0, 1],
      [0, 0, 0, 1, 1],
      [1, 0, 0, 1, 0],
      [1, 1, 0, 0, 1]
    ]
  }
}
```

- `edges.h`: rows x (cols-1), `1` = a segment between `(r, c)` and `(r, c+1)`.
- `edges.v`: (rows-1) x cols, `1` = a segment between `(r, c)` and `(r+1, c)`.
- `marks` (optional): rows x cols, `0` none, `1` = × (the line doesn't come here), `2` = • (it
  does). Solving aids; never needed.

## Rules

1. Draw one line, without branches, that enters at IN and leaves at OUT.
2. The line runs horizontally and vertically through cell centres and never leaves the board
   on the way.
3. Gray cells are ice; orthogonally connected gray cells form one ice area. The line passes
   through every ice area at least once.
4. The line may not turn on ice. It may cross itself, but only on ice.
5. The line passes between the two cells each arrow joins, in the arrow's direction when
   followed from IN to OUT.

White cells may stay unused, and so may cells of an ice area the line visits elsewhere. IN and
OUT count as part of the line: in an ice cell it goes straight on from the IN tag, and straight
out at the OUT tag.

### Success finishing criteria

Follow the line from IN, going straight on ice. It comes out at OUT; it has used every drawn
segment (so no stray pieces or loops); no white cell was visited twice; every arrow was passed in
its direction; and every ice area was visited. Marks are ignored.

## Puzzle Player

### Interactions

- **Drag to draw/erase**, as Masyu: press on a cell and drag through neighbouring cells. If the
  first segment crossed was already drawn the drag erases, otherwise it draws. Dragging straight
  over a line on ice makes a crossing.
- **Tap** a cell (no drag) to cycle its mark, as Country Road: none → × → • → none; right-click
  cycles backwards on the web.
- Arrows are clues only: their segments aren't drawn in advance.
- **Errors: On** (`liveValidate`), in red:
  - the segments at a white cell with 3 or more, or at an ice cell where the line turns (one
    horizontal and one vertical segment, and no others); IN and OUT count as segments;
  - the arrows on one piece of line that can't all point the same way along it, counting IN and
    OUT;
  - a closed loop;
  - once IN and OUT are joined: every arrow and ice area the line misses, and every stray segment.
- **Direction** switch, off by default (a checkbox above the board on the web, "Show direction" in
  the Options menu on Android): an arrowhead on every drawn segment whose direction is settled by
  IN, OUT or an arrow on the same stretch of line. A stretch runs straight through ice and through
  white cells with two segments, and ends at a loose end, a branch or a turn on ice. It gets no
  arrowheads while its clues disagree.
- Rules live in `icebarnRules.ts` with `icebarnRules.test.ts`; the Android engine ports the same
  functions.

### Appearance

- Dashed thin grid lines and a solid border, as printed. Ice is light gray with a thick outline.
- Arrows are small, thin and dark, centred on the line between their cells, and stay visible
  over the drawn line.
- IN and OUT are black tags with white text on the border, pointing into and out of the board.
  The text stays upright on every side (print turns it on the top and bottom).
- The line is a thick stroke between cell centres in the player's chosen line style, with short
  stubs from the IN and OUT tags. At a crossing both lines are drawn straight through.
- Direction arrowheads are small blue triangles in the middle of each segment, left out where an
  arrow is printed.

### Progress calculation

`(arrows with a segment drawn through them + ice areas with a segment in them) / (arrows + ice
areas) * 100`.

## Puzzle Editor

### Interactions

Mode chips above the board:

- **Ice**: click a cell to toggle it.
- **Arrows**: click near the line between two cells to cycle none → right → left → none (down →
  up on a horizontal line).
- **IN** / **OUT**: click a border position to move the tag there.
- `+` / `−` buttons add or remove the bottom row and the right column; a tag on a removed row or
  column moves to the last one left.

### Format problems (hard block, also in the API's `semanticChecks`)

- `cells`, `arrows.h` and `arrows.v` don't have matching dimensions.
- IN or OUT is off the board.
- IN and OUT are at the same place.

### Misread warnings (overridable)

- No ice, or no arrows.
- Two arrows (IN and OUT included) both point into, or both out of, one white cell.

## Puzzle Parser

`parsers/src/puzzle_parsers/icebarn/`. No OCR and no Gemini.

- **Board and grid:** `rectify_board` (which flattens), then the dashed grid lines. The IN and OUT
  tags cover part of the border, and photos show parts of neighbouring boards.
- **Ice:** the shared `cell_fill.shaded_cells` on the halftone gray.
- **Arrows:** each inner cell edge is tested for ink reaching across it on both sides of its
  middle (the shaft); the heavier end is the head. Thick ice outlines and dashes run along the
  edge instead. On the samples every arrow's shaft scores 1.0 and nothing else over 0.4.
- **IN and OUT:** the two border places that are black both outside and inside the border, found
  on a copy of the photo with a cell of room around the board. OUT's point is outside the board,
  so the narrower outer end is OUT; the letters aren't read. If two tags aren't found, IN and OUT
  are put at one place, a format problem the admin has to fix before saving.
- **Tests:** the three boards pinned at full size, at 2000px and at 1200px, and board 2 turned to
  each side.

## Solver

`player/solver/src/plugins/icebarn/`, a SAT plugin.

- The board is cut into runs: the straight ways over ice between two white cells, or between one
  and IN or OUT. Each run has two variables, one per direction. A white cell is entered and left
  at most once, and as often entered as left.
- Runs with an arrow are used in its direction, and each ice area has at least one run used.
- "One line" is enforced lazily. A closed loop apart from the line is ruled out only when it
  matters: when it holds an arrow, or the only visit to an ice area. Any other is dropped from
  the answer.
- Tested against brute force on 3,000 random small boards, and on the samples' CP-SAT answers.
- Speed: the samples take a few milliseconds. Made-up boards with one answer took 2-27 ms at
  10x10 and 14-83 ms at 17x17. Boards with few arrows and many answers can take over 2 s even at
  10x10, and boards larger than 17x17 haven't been measured.

## Android port

- **Player:** `IcebarnEngine` and `IcebarnBoard` on `ZoomableBoard`, with Country Road's drag for
  the line, "Show direction" in the Options menu, taps through `vm::tapShadeCell` for the marks (`ShadeMarkEngine`, × as "shaded", • as
  "marked"), and `liveValidate` from the ported rules.
- **Admin review editor** (`IcebarnAuthoring`, `IcebarnEditor`): mode chips **Ice**, **Arrows**,
  **IN** and **OUT** as on the web, add or remove a row or column, problems list.
  `IcebarnMiniBoard` for the batch tile.
- Not a picture puzzle, not incubating.

# Misc

## Coordinate convention

- Cells are `(row, col)`, zero-based.
- Player values, row first: `"h:row,col"` / `"v:row,col"` → `1` a segment, `"m:row,col"` → `1`
  × / `2` •.
