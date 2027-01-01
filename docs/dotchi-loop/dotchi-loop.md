# Dotchi Loop (ドッチループ)

**Puzzle Type ID:** 77

Printed as ドッチループ / DOTCHI-LOOP; first appeared in Nikoli 167 (June 2019). "Dotchi" is
"which of the two?": straight or turning.

## Question structure description

A rectangular grid of dashed thin lines, divided into **rooms** of any shape by thick walls,
with a thick border. Some cells hold a white circle, some a black one. A room can hold any
number of each, or none.

### Canonical JSON structure

The example on the rules page ([rules.jpg](rules.jpg)):

```json
{
  "cells": [
    [0, 1, 1, 1, 1, 1, 1],
    [1, 2, 0, 0, 0, 1, 0],
    [1, 0, 1, 0, 0, 2, 0],
    [0, 1, 0, 0, 0, 0, 1],
    [2, 0, 0, 0, 1, 0, 0],
    [1, 1, 1, 2, 2, 1, 2],
    [0, 0, 0, 0, 0, 0, 0]
  ],
  "grids": {
    "h": [
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [0, 0, 1, 1, 1, 1, 1],
      [1, 0, 0, 0, 0, 0, 0],
      [0, 1, 0, 0, 0, 0, 0]
    ],
    "v": [
      [0, 1, 0, 1, 0, 0],
      [0, 1, 0, 1, 0, 0],
      [0, 1, 0, 0, 1, 0],
      [0, 1, 0, 0, 1, 0],
      [0, 1, 1, 0, 0, 0],
      [1, 1, 1, 0, 0, 0],
      [0, 0, 1, 0, 0, 0]
    ]
  }
}
```

- `cells`: rows x cols, `0` = empty, `1` = white circle, `2` = black circle (as Masyu).
- `grids.h`: (rows-1) x cols. `1` = a wall between `(r, c)` and `(r+1, c)`.
- `grids.v`: rows x (cols-1). `1` = a wall between `(r, c)` and `(r, c+1)`.
- Rooms are the cells joined across `0` edges; the outer border is always a wall (as Country
  Road).

### Sample images

- [board-dotchi-loop-1.jpg](board-dotchi-loop-1.jpg): puzzle 1 (10x10, 37 white and 11 black
  circles, 9 rooms), with parts of the example above it and the left edge of puzzle 2.
- [board-dotchi-loop-2.jpg](board-dotchi-loop-2.jpg): puzzle 2 (10x10, 35 white, 13 black,
  9 rooms), with part of the example's answer and of puzzles 1 and 3.
- [board-dotchi-loop-3.jpg](board-dotchi-loop-3.jpg): puzzle 3 (10x10, 32 white, 15 black,
  10 rooms), with the right edge of puzzle 2.
- [rules.jpg](rules.jpg): the rule text and the 7x7 example, with its answer.

Read by eye and solved with CP-SAT under the rules below, puzzles 1, 2 and 3 and the example
each have exactly one answer; the example's is the printed one.

## Answer structure description

The loop's segments between neighbouring cell centres (as Masyu), plus the player's marks.

### Canonical JSON structure

Answer to the example:

```json
{
  "edges": {
    "h": [
      [1, 1, 0, 1, 0, 1],
      [0, 0, 0, 0, 1, 0],
      [0, 0, 1, 0, 0, 0],
      [1, 1, 0, 1, 1, 1],
      [0, 0, 0, 1, 1, 0],
      [1, 1, 0, 0, 0, 0],
      [1, 1, 1, 1, 1, 0]
    ],
    "v": [
      [1, 0, 1, 1, 1, 1, 1],
      [1, 0, 1, 1, 0, 0, 1],
      [1, 0, 0, 0, 0, 0, 1],
      [0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 0, 0, 1, 0],
      [1, 0, 0, 0, 0, 1, 0]
    ]
  }
}
```

- `edges.h`: rows x (cols-1), `1` = a segment between `(r, c)` and `(r, c+1)`.
- `edges.v`: (rows-1) x cols, `1` = a segment between `(r, c)` and `(r+1, c)`.
- `marks` (optional): rows x cols, `0` none, `1` = × (the loop doesn't come here), `2` = • (it
  does). Solving aids; never needed.

## Rules

1. Draw lines through some of the cells to make one single loop.
2. Lines run horizontally and vertically through cell centres. They may not cross or branch.
3. The loop passes through every white circle. Within one room, it either goes straight on all
   of the white circles or makes a right-angle turn on all of them.
4. The loop may not pass through a black circle.

The loop may enter a room several times or not at all (if the room has no white circle), and
may do as it likes in cells without a circle.

### Success finishing criteria

The segments form one closed loop without branches, it visits every white circle and no black
one, and in each room the white circles are all straight or all turns. Marks are ignored.

## Puzzle Player

### Interactions

- **Drag to draw/erase**, as Masyu: press on a cell and drag through neighbouring cells. If the
  first segment crossed was already drawn the drag erases, otherwise it draws.
- **Tap** an empty cell (no drag) to cycle its mark, as Country Road: none → × → • → none;
  right-click cycles backwards on the web. Cells with a circle take no mark: the circle already
  says whether the loop comes there.
- **Errors: On** (`liveValidate`), in red:
  - in a room where the loop goes straight on one white circle and turns on another, every
    white circle it has passed through;
  - a black circle with a segment on it;
  - the segments at a cell with 3 or more;
  - a closed loop that leaves out a white circle or another drawn segment.
- Rules live in `dotchiLoopRules.ts` with `dotchiLoopRules.test.ts`; the Android engine ports
  the same functions.

### Appearance

- Dashed thin grid lines, thick walls and border, as printed. Circles about 0.75 of a cell
  across: white with a dark outline, black filled.
- The loop is a thick stroke between cell centres in the player's chosen line style, over the
  circles. Marks are gray, under the loop.

### Progress calculation

`(white circles the loop passes through / all white circles) * 100`. A circle counts once it
has two segments, whether or not it agrees with its room.

## Puzzle Editor

### Interactions

Mode chips above the board:

- **Circles**: click a cell to cycle none → white → black → none.
- **Walls**: click near a line to toggle the wall there.
- `+` / `−` buttons add or remove the bottom row and the right column.
- Walls are edited freely; nothing is refused or auto-fixed.

### Format problems (hard block, also in the API's `semanticChecks`)

- `cells`, `grids.h` and `grids.v` don't have matching dimensions.
- A wall that doesn't close off a room (both sides still in the same room).

### Misread warnings (overridable)

- No white circles.
- Only one room.

## Puzzle Parser

`parsers/src/puzzle_parsers/dotchi_loop/`. No OCR and no Gemini.

- **Board and grid:** `rectify_board` (which flattens), then the dashed grid lines. Every photo
  also shows parts of neighbouring boards; the border finder must take the whole one.
- **Walls:** `grid_utils.classify_border_thickness`.
- **Circles:** each cell centre is tested for a printed ring (shared `ring_probe`, with radii for
  circles this big), and the brightness inside it tells white from black. On the samples a
  circle has at least 0.96 of its outline inked and an empty cell at most 0.35; black ones are at
  most 0.33 as bright as the paper, white ones as bright.
- **Tests:** the three boards pinned at full size, 2000px and 1200px.

## Solver

`player/solver/src/plugins/dotchi-loop/`, a SAT plugin.

- A variable per segment, and one per room: "straight here". Each cell has none or two segments,
  a white circle two and a black one none; a white circle's two are opposite each other exactly
  when its room's variable holds.
- One loop is enforced lazily (`loop/through.ts`, shared with Middle Loop): when the white
  circles are on several loops, each of those must be left by the line, and the board is solved
  again. Loops without a white circle are dropped.
- Checked against brute force on 3,000 random boards up to 4x5, and it gives the CP-SAT answers
  of the three samples and the printed answer of the example.
- Speed: about 2 ms on each 10x10 sample, 10 ms at most over 60 variable orders each.

## Android port

- **Player:** `DotchiLoopEngine` and `DotchiLoopBoard` on `ZoomableBoard`, with Country Road's
  drag for the loop, taps through `vm::tapShadeCell` for the marks (`ShadeMarkEngine`, × as
  "shaded", • as "marked", none on circles), and `liveValidate` from the ported rules.
- **Admin review editor** (`DotchiLoopAuthoring`, `DotchiLoopEditor`): mode chips **Circles**
  (tap a cell to cycle it) and **Walls** (tap a line to toggle it), add or remove a row or column
  at any edge, problems list, as Country Road. `DotchiLoopMiniBoard` for the batch tile.
- Not a picture puzzle, not incubating.

# Misc

## Coordinate convention

- Cells are `(row, col)`, zero-based.
- Player values, row first: `"h:row,col"` / `"v:row,col"` → `1` a segment, `"m:row,col"` → `1`
  × / `2` •.
