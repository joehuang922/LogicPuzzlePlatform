# Heyamaru (へやまる)

**Puzzle Type ID:** 55 (incubating: a reader-invented type, 仮題, from one magazine
appearance)

## Question structure description

A rectangular grid tiled by rectangular rooms drawn with thick borders, exactly as
in Heyawake. Some rooms carry a number in their top-left cell. The player puts
circles in cells: a single circle ○ counts 1, a double circle ◎ counts 2.

### Canonical JSON structure

Same shape as Heyawake (type 21):

```json
{
  "width": 5,
  "height": 5,
  "rooms": [
    { "r": 0, "c": 0, "w": 1, "h": 1, "clue": 2 },
    { "r": 0, "c": 1, "w": 2, "h": 2, "clue": null }
  ]
}
```

- `width`, `height`: grid size in cells.
- `rooms`: rectangles tiling the grid exactly. Each has `r`, `c` (its top-left cell,
  zero-based), `w`, `h` (size, ≥ 1) and `clue`. The clue is the room's circle total
  (integer ≥ 0) or `null` for a room without a number. A clue is drawn in the
  room's top-left cell.

### Sample images

- [board-heyamaru-1.jpg](board-heyamaru-1.jpg): puzzle 1 (6x6) whole, the example
  with its answer, and part of puzzle 2.
- [board-heyamaru-2.jpg](board-heyamaru-2.jpg): puzzle 2 (6x6) whole, and the bottom
  of puzzle 1.
- [example.jpg](example.jpg): rule ④, the example (5x5) and its answer.
- [rule.jpg](rule.jpg): rules ①–③.

Canons read from the photos: `example.canon.json`, `board-heyamaru-1.canon.json` and
`board-heyamaru-2.canon.json`. Each has exactly one solution (checked with CP-SAT),
stored in `*.solution.json`. The example's solution is the printed answer.

## Answer structure description

```json
{ "states": [[2, 0, 1, 0, 2], [0, 3, 0, 0, 0]] }
```

- `states`: a `height` x `width` grid. `0` = unset, `1` = ○, `2` = ◎, `3` = dot
  (the player's "no circle here" mark).

Only `1` and `2` count when checking the answer. `0` and `3` are both "no circle".

## Rules

1. Put circles (○ or ◎) in some cells.
2. A number in a room is the room's circle total, counting ○ as 1 and ◎ as 2. A
   room without a number may hold any number of circles. A clue cell may hold a
   circle itself.
3. When a row or column holds more than one ◎, at least one ○ must lie between any
   two of them.
4. Circled cells may not be orthogonally adjacent, and the circles may not split the
   board: all cells without a circle form one orthogonally connected region.

### Success finishing criteria

Every numbered room's total equals its number, no two ◎ in a row or column are
without a ○ between them, no two circles touch by an edge, and the cells without a
circle are connected.

## Puzzle Player

### Interactions

- Left-click a cell to cycle unset → ○ → ◎ → dot → unset. Right-click cycles
  backward.
- ○ is a thin circle, and ◎ is two concentric circles. Both are drawn around any
  clue in the cell, so the clue stays readable. A dot is a small centred dot.
- Room borders are thick and cell lines are thin, as in Heyawake.
- **Errors On** (`liveValidate`) shows the following in red:
  - a clue whose room total is already over its number, or whose room has no unset
    cells left and the total is wrong;
  - two circles that touch;
  - two ◎ in a line with no ○ between them.

  The connectivity rule is checked only for completion.

### Progress calculation

`(cells with any state (○, ◎ or dot) / total cells) * 100`, as in Heyawake.

## Puzzle Editor

### Interactions

This is the Heyawake editor.

- Click a cell to cycle its room's clue: none → 0 → 1 → … → 2 × room cells → none.
- Click an edge to toggle it between a wall and a thin line. A layout whose rooms
  aren't rectangles stays as drawn: it is listed and marked as a format problem, and
  it blocks saving.
- Use the width and height controls to resize the grid.
- Format problems (a hard block, also rejected by the API's `semanticChecks`):
  - the rooms don't tile the grid (gaps, overlaps, or rooms off the board);
  - a clue is larger than 2 × the room's cell count.
- Warning (can be overridden): there are no clues.

## Puzzle Parser

- The board is the same as Heyawake's: a solid line grid with thick room walls. The
  parser uses:
  - `rectify_board` to find and flatten the board;
  - `find_grid_lines` for the grid;
  - `classify_border_thickness` for the walls;
  - a bounding-box fit for each room.
- Clues are read with EasyOCR through `cell_ocr` (`allow_multi_digits=True`). A
  room's clue is the number read in its top-left cell. If a number turns up in another
  cell of the room, the room still takes that number.
- Each photo is a page of small boards: the example, its answer, and the two puzzles.
  At the Android size the dark-pixel projection box spans several of them, with
  partly inked edges. The shared border finder then takes a fully inked board contour
  inside that box (`_board_inside_box` in `grid_utils.py`), the one this puzzle needs.
  Across every sample photo in `docs/`, at full and Android size, this changes only
  the two Heyamaru boards and one combo sudoku page, which combo sudoku's own
  detection handles.
- The example photo shows the question and its answer side by side, so the border
  finder doesn't isolate the question. It is kept as a rules sample and not parsed.
  Puzzle 1 and puzzle 2 are the parse samples, pinned at full size and at 2000px.

# Android port

- **Player:** a single tap cycles unset → ○ → ◎ → dot → unset, with no drag. This
  isn't the shared `ShadeMarkEngine` interaction, because there are four states.
  Same look and Errors On as the web board.
- **Admin review editor:** a port of the Heyawake room editor (`HeyawakeAuthoring` /
  `HeyawakeRoomEditor`). It provides:
  - tap a cell to cycle its room's clue (up to 2 × cells);
  - tap an edge to toggle a wall;
  - add or remove a row or column;
  - the problems list (format problems as on the web, plus the "No clues" warning).
- No thumbnail: this isn't a picture puzzle.

## Solver

`player/solver/src/plugins/heyamaru` proves uniqueness at create/edit (the auto-solve
gate) and stores the circles for the on-track check. It uses the SAT solver (`src/sat/`).
- Two variables per cell: a circle, and that it is a double one.
- That the plain cells hang together is enforced lazily: a clause is added when an answer
  falls apart.
- As of 2026-12-28 the 2 production boards are both unique and settle in about 10 ms.

# Misc

## Coordinate convention

Player values are keyed `"col,row"`, with value `1` = ○, `2` = ◎, `3` = dot. Unset
cells are omitted. Room `r`/`c` are zero-based, with row 0 at the top.
