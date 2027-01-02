# Kinkonkan (キンコンカン)

**Puzzle Type ID:** 78

Printed as キンコンカン; first appeared in Nikoli 89 (December 1999). The name is the sound of a
bell: light bounces off mirrors inside the grid.

## Question structure description

A rectangular grid of solid thin lines, divided into **rooms** of any shape by thick walls, with
a thick border. All cells are empty. Outside the border, next to some rows and columns, stand
**clues**: a letter and a number, such as `A2`. Each letter appears exactly twice, both times with
the same number.

### Canonical JSON structure

The example on the rules page ([rules.jpg](rules.jpg)):

```json
{
  "grids": {
    "h": [
      [0, 1, 1, 1, 0],
      [1, 1, 0, 0, 1],
      [1, 0, 0, 1, 1],
      [0, 1, 1, 1, 0]
    ],
    "v": [
      [0, 1, 0, 0],
      [1, 0, 1, 1],
      [0, 1, 1, 0],
      [1, 1, 0, 1],
      [0, 0, 1, 0]
    ]
  },
  "clues": {
    "top": ["", "D2", "", "E3", ""],
    "right": ["B2", "B2", "", "F1", "E3"],
    "bottom": ["", "A1", "D2", "C1", "F1"],
    "left": ["", "C1", "A1", "", ""]
  }
}
```

- `grids.h`: (rows-1) x cols. `1` = a wall between `(r, c)` and `(r+1, c)`.
- `grids.v`: rows x (cols-1). `1` = a wall between `(r, c)` and `(r, c+1)`.
- Rooms are the cells joined across `0` edges; the outer border is always a wall (as Country
  Road).
- `clues.top` / `clues.bottom`: one string per column, left to right. `clues.left` /
  `clues.right`: one per row, top to bottom. `""` = no clue, otherwise a capital letter followed
  by the number (`0` or more).

### Sample images

- [board-kinkonkan-1.jpg](board-kinkonkan-1.jpg): puzzle 1 (8x8, 12 rooms, letters A to G), with
  the left clues of puzzle 2.
- [board-kinkonkan-2.jpg](board-kinkonkan-2.jpg): puzzle 2 (8x8, 16 rooms, A to H), with clues of
  puzzles 1 and 3 on either side.
- [board-kinkonkan-3.jpg](board-kinkonkan-3.jpg): puzzle 3 (8x8, 14 rooms, A to G).
- [rules.jpg](rules.jpg): the rule text and the 5x5 example, half solved and with its answer.

With the clues read by eye and the walls by the shared wall detector, CP-SAT finds exactly one
answer to puzzles 1, 2 and 3 and to the example; the example's is the printed one.

## Answer structure description

The mirror in each cell, plus the player's marks.

### Canonical JSON structure

Answer to the example:

```json
{
  "mirrors": [
    [1, 0, 0, 1, 0],
    [0, 0, 0, 2, 0],
    [0, 2, 2, 0, 0],
    [0, 0, 0, 0, 1],
    [2, 0, 0, 0, 0]
  ]
}
```

- `mirrors`: rows x cols, `0` none, `1` = `/`, `2` = `\`.
- `marks` (optional): rows x cols, `1` = • (no mirror here). A solving aid; never needed.

## Rules

1. Place mirrors in some cells by drawing a diagonal line from corner to corner.
2. Light enters the grid from each clue, at a right angle to the border. It turns 90 degrees at
   every mirror it meets, and must come out at the other clue with the same letter.
3. The number is how many times the light is reflected on the way.
4. Every room holds exactly one mirror.

Mirrors reflect on both sides. A light may cross itself or another light, and may hit the same
mirror twice, once on each side; that counts as two reflections.

### Success finishing criteria

Every room has exactly one mirror, and the light from every clue comes out at the clue with the
same letter after exactly the printed number of reflections. Marks are ignored.

## Puzzle Player

### Interactions

- **Tap** a cell to cycle `none → / → \ → • → none`; right-click cycles backwards on the web.
  No drag.
- **Light switch** (off by default): shows where the light goes with the mirrors placed so far.
  - The light of every clue is drawn from the border through the cell centres, turning at each
    mirror, until it leaves the grid. It updates with every mirror placed or removed. Cells
    without a mirror let it straight through, marked or not.
  - Each letter has its own color, and its two clues take that color too. Once the two clues of a
    letter are joined, their light is one line. Until then each clue has its own line, ending in
    an arrowhead where it leaves the grid.
  - Beside the exit, and at both clues once they are joined, a small count says how many
    reflections the light made. A light that leaves
    at the wrong place or with the wrong count isn't called wrong: that is for Errors: On.
  - **Tapping a clue** lights that letter alone, whether or not the switch is on; tapping it again
    puts it back. This keeps a busy board readable.
  - The switch and the clue picked stay as they are through undo and redo. They aren't saved with
    the answer and change neither progress nor completion.
- **Errors: On** (`liveValidate`), in red:
  - every mirror of a room with two or more;
  - a room whose cells are all marked •;
  - a clue whose light is settled and comes out at the wrong place or after the wrong number of
    reflections, or that has already passed its number. Light is settled as far as it runs through
    decided cells: those with a mirror or a •, and the rest of a room that has its mirror.
- Rules and light tracing live in `kinkonkanRules.ts` with `kinkonkanRules.test.ts`; the Android
  engine ports the same functions.

### Appearance

- Solid thin grid lines, thick walls and border, as printed. Clues stand outside the border at
  their row or column, about half a cell high.
- A mirror is a thick dark diagonal from corner to corner; a mark is a small gray dot.
- Light is a thinner, half-transparent line under the mirrors. Two unjoined letters' lights can run
  the same way in opposite directions (with no mirror between an `A` and a `D`, each comes out at
  the other). The second is then dashed over the first, so both colors show.

### Progress calculation

`(rooms with exactly one mirror / all rooms) * 100`, whether or not the mirror is right.

## Puzzle Editor

### Interactions

- **Walls**: click near a line to toggle the wall there.
- **Clues**: click a slot outside the border and type the clue (`A2`); empty clears it.
- `+` / `−` buttons add or remove the bottom row and the right column. The clues on the bottom and
  right stay on the border.
- Walls are edited freely; nothing is refused or auto-fixed.

### Format problems (hard block, also in the API's `semanticChecks`)

- `grids.h`, `grids.v` and the four clue lists don't have matching dimensions.
- A wall that doesn't close off a room (both sides still in the same room).
- A clue that isn't a letter and a number.
- A letter that doesn't appear exactly twice, or has two different numbers.

### Misread warnings (overridable)

- No clues.
- Only one room.
- The letters used skip one (A, B, D): likely a misread letter.

## Puzzle Parser

`parsers/src/puzzle_parsers/kinkonkan/`.

- **Board and grid:** `rectify_board` (which flattens) and the solid grid lines. On all three
  samples and the example this finds the right size and every wall with no tuning.
- **Walls:** `grid_utils.classify_border_thickness`.
- **Clues:** one slot per row and column end, just outside the border, cropped with
  `cell_ocr.crop_cell` from an image that keeps a strip around the board: 1.2 cells wide at the
  sides and 0.85 cells tall above and below. Photos also show neighbouring puzzles' clues, about
  two cells away, so a slot can't be much larger.
- A letter with a number isn't a plain number, so the slots go through
  `cell_classify.classify_cells` (Gemini) with the shared target `LetteredIntegerTarget`. A clue
  it can't read is left out.
- **Pair check:** each letter must appear twice with the same number, so nearly every misread
  shows up as a format problem in the review editor. The parser doesn't guess.
- **Tests:** the three boards pinned at full size, 2000px and 1200px, with the clue reads stubbed.
  Read live with Gemini, twice at each size, all 18 reads had every wall and clue right.

## Solver

`player/solver/src/plugins/kinkonkan/`, a SAT plugin (`sat.ts`).

- A variable per cell for `/` and for `\`, exactly one mirror per room, and per letter one for
  every side of every cell: its light runs there. A mirror or an empty cell says which of a
  cell's four sides carry the same letter; the border fixes the letter at each clue.
- The number counts the mirror faces that carry the letter. Light going round in a closed ring
  could be counted by mistake, so each answer is checked by tracing and such a ring is ruled out
  when it appears.
- Checked against brute force on 3,000 random small boards.
- The 8x8 samples take about 40 ms, 94 ms at worst over 60 variable orders. There is no larger
  printed board to time. On made-up boards, 10x10 took 0.2 to 0.5 s and 12x12 mostly about 1 s
  (one of four ran past 8 s), and all four 14x14s ran past 8 s. Such a board is `unknown` at
  upload.

## Android port

- **Player:** `KinkonkanEngine` and `KinkonkanBoard` on `ZoomableBoard`, with the same tap cycle
  (two mirrors and a mark, so not the shared shade-and-mark cycle). The light switch is **Show
  light** in the play options menu, beside "Show errors"; tapping a clue lights its letter.
- **Admin review editor** (`KinkonkanAuthoring`, `KinkonkanEditor`): mode chips **Walls** (tap a
  line to toggle it) and **Clues** (tap a slot to type its clue), add or remove a row or column,
  problems list. `KinkonkanMiniBoard` for the batch tile.
- Not a picture puzzle, not incubating.

# Misc

## Coordinate convention

- Cells are `(row, col)`, zero-based.
- Player values, row first: `"c:row,col"` → `1` `/`, `2` `\`, `3` •.
