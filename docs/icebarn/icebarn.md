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
- **Arrows:** each inner cell edge is tested for a shaft crossing it at its middle; the heavier
  end is the head. Thick ice outlines and dashes run along the edge, the shaft across it.
- **IN and OUT:** a big black blob across the border. IN's point is inside the board and OUT's
  outside, so the letters needn't be read.
- **Tests:** the three boards pinned at full size and at 2000px.

## Solver

`player/solver/src/plugins/icebarn/`, a SAT plugin (figures filled in once it's built).

- Two variables per pair of neighbouring cells, one per direction. A white cell is entered and
  left at most once; on ice whatever enters goes straight on.
- Arrows are fixed, and each ice area has at least one cell used.
- "One line" is enforced lazily: a closed loop apart from the line is ruled out only when an
  answer has one.

## Android port

- **Player:** `IcebarnEngine` and `IcebarnBoard` on `ZoomableBoard`, with Country Road's drag for
  the line, taps through `vm::tapShadeCell` for the marks (`ShadeMarkEngine`, × as "shaded", • as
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
