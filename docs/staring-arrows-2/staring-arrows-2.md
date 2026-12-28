# Staring Arrows 2 (見つめあう矢印2)

**Puzzle Type ID:** 60 (incubating: a reader-invented type, 仮題, from one magazine
appearance. It extends an older reader puzzle, 見つめあう矢印, with the rule that the
arrow-free white cells are connected.)

## Question structure description

A rectangular grid of solid lines. Some cells are black; a black cell may hold a white
number (0–4). The other cells are white, and the player places arrows in some of them.

### Canonical JSON structure

The rule sheet's 4x4 example:

```json
{
  "cells": [
    [-1, 3, -1, 2],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, 5]
  ]
}
```

- `cells`: `rows x cols`, as Akari:
  - `-1` = white cell;
  - `0`–`4` = black cell showing that number;
  - `5` = black cell with no number.

### Sample images

- [rule-1.jpg](rule-1.jpg): the title and rules ①–②.
- [rule-2.jpg](rule-2.jpg): rules ③–④, the 4x4 example and its answer, the top of puzzle 1.
- [board-staring-arrows-2-1.jpg](board-staring-arrows-2-1.jpg): puzzle 1, 4x4, plus the top of
  puzzle 2 and a board hidden under a thumb.
- [board-staring-arrows-2-2.jpg](board-staring-arrows-2-2.jpg): puzzle 2, 6x6, plus the top of
  puzzle 3, the example's answer and a board under a thumb.
- [board-staring-arrows-2-3.jpg](board-staring-arrows-2-3.jpg): puzzle 4, 8x8, plus the bottom
  of puzzle 3 under a thumb.

Puzzle 3 is never shown whole, so it isn't a sample.

## Answer structure description

```json
{
  "arrows": [
    [3, 0, 3, 0],
    [0, 2, 0, 4],
    [0, 0, 0, 0],
    [1, 0, 1, 0]
  ]
}
```

`arrows` is `rows x cols`: `1` = ↑, `2` = →, `3` = ↓, `4` = ←, `5` = dot (the player's
"no arrow here" mark, kept so it survives a reload), `0` = empty. Black cells are `0`.
Only `1`–`4` count when checking; `0` and `5` are both no arrow. (This is the example's
answer.)

## Rules

1. Place an arrow (←, →, ↑ or ↓) in some white cells.
2. Every arrow has exactly one partner: an arrow in the same row or column pointing back
   at it, so the two face each other. Between partners there is at least one white cell,
   and no other arrow and no black cell.
3. A number gives how many arrows are in the white cells orthogonally next to it.
4. The white cells without an arrow are all connected orthogonally.

### Success finishing criteria

For every arrow, the first arrow along its direction (before a black cell or the border)
points back at it and is not its neighbour, with every cell between them white. Every
number has exactly its count of arrows beside it. The arrow-free white cells form one
orthogonally connected group.

Because an arrow's partner is the first arrow it meets, pairs can't share a partner: a
third arrow behind one of them meets an arrow pointing the same way, not back at it.

## Puzzle Player

### Interactions

- **Drag** from a white cell along its row or column:
  - to a cell two or more steps away: places a facing pair, an arrow at each end pointing
    at the other. It replaces whatever was in the two end cells; the cells between are
    left alone.
  - to the next cell: places one arrow in the start cell pointing at that cell (a pair
    can't be neighbours, so this is never a pair).
- **Click** a white cell to cycle it: empty → dot → empty. Clicking an arrow clears it.
  Right-click does the same.
- Black cells take no input.
- Look (Akari's): black cells fill ink (`#222`) with the number in white; white cells are
  paper with `#bbb`-style thin lines and a thick ink border. Arrows are ink, a shaft and
  head filling most of the cell. Dots are small muted (`#888`) discs.
- **Errors On** (`liveValidate`) marks only what more input can't fix:
  - an arrow is red when the first arrow along its direction doesn't point back at it,
    or points back from the very next cell; or when no arrow is ahead and every white
    cell it could still pair with (two or more steps ahead, before a black cell or the
    border) is dotted;
  - a number is ringed red when more arrows than it are beside it, or too few of its
    white neighbours are still open (empty, not dotted) to reach it;
  - dotted cells are tinted red when arrows already cut them off from other dotted
    cells (empty cells count as passable).
- Android: drag and tap work the same (drag through `onDrawStart` / `onDrawTo`, tap through
  `onTapCell`); two fingers pan and zoom. Same `"r,c"` keys and `{arrows}` answer as web.

### Progress calculation

`(white cells covered by valid pairs / white cells) * 100`, rounded. A pair is valid when
its two arrows face each other as the rules require (first arrow ahead, at least one white
cell between). It covers its two arrow cells and the cells between them. This grows as the
player places correct pairs; a solved board needn't reach 100 (the example's solution
covers 10 of 13 white cells), and completion shows as solved anyway.

## Puzzle Editor

### Interactions

- Click a cell to cycle it: white → black → black 0 → 1 → 2 → 3 → 4 → white. Right-click
  cycles backward.
- Add / remove a row at the bottom and a column at the right.
- Format problems (a hard block, also rejected by the API's `semanticChecks`), listed
  above the board and marked on it:
  - `cells` is ragged, or smaller than 2x2;
  - a number larger than its count of white neighbours.
- Warnings (overridable): no numbers; no white cell.

## Puzzle Parser

`parsers/src/puzzle_parsers/staring_arrows_2/`, number clues through EasyOCR, so the id is in
`_OCR_TYPES`.

- The board is found with `grid_utils.rectify_board` (so flattened), its solid lines with
  the shared line finder.
- Each cell is black or white by its mean darkness. A black cell's digit is white on
  black, so its crop is inverted to dark-on-light and read through `cell_ocr.read_cells`
  (`allow_multi_digits=False`, `allow_zero=True`, `max_value=4`); an empty read is `5`.
- Sample pages show parts of neighbouring puzzles (and a thumb over some of them); the
  border finder must take the complete board. On sample 1 at 2000px the first border
  search found no board contour and fell back to a dark-pixel box running from the
  page's top rule down to the board. A full-size photo was already searched again inside
  that box, where the board is most of the frame, and read right. `rectify_board` now
  runs that second search on an Android-sized image too, whenever the first box leaves out
  a tenth of the frame or more. This changes the shared finder for every parser; the
  whole parser suite still passes.
- The three samples are pinned in `tests/test_staring_arrows_2_parser.py` at full size and at
  2000px. They and the rule example (`rule.canon.json`, transcribed by hand) each have
  exactly one solution (CP-SAT), saved as `*.solution.json`.

# Android port

- **Player:** `StaringArrows2Engine` ports `staringArrows2Rules.ts`; `StaringArrows2Board`
  draws the same look, with drag for arrows and pairs and tap for dots, and Errors On.
- **Admin review editor** (`StaringArrows2Authoring`, `StaringArrows2Editor`): tap a cell to
  cycle it (white → black → 0 … 4 → white). Add / remove a row or column. The problems
  list matches the web editor's; problem cells are framed red.
- No thumbnail: not a picture puzzle.

## Solver

`player/solver/src/plugins/staring-arrows-2` proves uniqueness at create/edit (the auto-solve
gate) and stores the arrows for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per pair of cells that could hold two facing arrows, and one per cell.
- That the free white cells hang together is enforced lazily: a clause is added when an
  answer falls apart.
- As of 2026-12-28 no board is in production; the 3 printed ones are all unique and settle in a
  few ms.

# Misc

## Coordinate convention

Player values are keyed `"r,c"` (row, column; zero-based, row 0 at the top): `1`–`4` =
↑ → ↓ ←, `5` = dot; empty cells are omitted. `cells` and `arrows` are indexed `[row][col]`.
