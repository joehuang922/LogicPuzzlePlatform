# Double L-Ring (だぶるえるりんぐ)

**Puzzle Type ID:** 68

**Incubating:** yes. A reader-submitted variant of [L-Ring](../l-ring/l-ring.md) (type 33), printed in オモロパズル under a provisional title (仮題) with two puzzles.

Double L-Ring is L-Ring with **two** loops that may cross each other. The question format, the arrow rule, the editor and the parser are L-Ring's. The answer format is L-Ring's too, but a cell may now hold a crossing (4 segments).

## Question structure description

Same as L-Ring. The board is a rectangular grid with dashed thin lines and a solid outer border, and it has no rooms. Some cells hold a bold filled **arrow** pointing up, right, down or left. Every other cell is empty.

### Canonical JSON structure

The rule sheet's 5x5 example:

```json
{
  "cells": [
    [0, 0, 0, 3, 0],
    [0, 0, 3, 0, 0],
    [0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0],
    [0, 2, 0, 0, 1]
  ]
}
```

- `cells`: `rows x cols` integers. `0` = empty, `1` = arrow up, `2` = arrow right, `3` = arrow down, `4` = arrow left (clockwise from up).

Puzzle 1 (`double-l-ring-board-1.jpg`, 8x8):

```json
{
  "cells": [
    [0, 0, 0, 4, 0, 0, 0, 3],
    [0, 3, 0, 0, 4, 0, 0, 0],
    [0, 0, 4, 0, 0, 0, 0, 0],
    [0, 0, 4, 0, 0, 0, 0, 3],
    [2, 0, 0, 0, 0, 0, 0, 0],
    [0, 2, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 0, 2, 0, 0, 0],
    [0, 0, 0, 1, 0, 0, 0, 1]
  ]
}
```

Puzzle 2 (`double-l-ring-board-2.jpg`, 8x8):

```json
{
  "cells": [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 2, 0, 0, 4, 0, 0, 3],
    [0, 0, 0, 2, 0, 0, 0, 0],
    [0, 0, 0, 4, 0, 1, 0, 0],
    [0, 3, 0, 4, 0, 0, 0, 1],
    [0, 0, 1, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 4, 0],
    [0, 0, 0, 0, 0, 1, 0, 0]
  ]
}
```

A CP-SAT search finds exactly one solution for each of the three boards under the rules below. The example's solution matches the printed 答え. That checks both the reads and the rules.

### Sample images

- [double-l-ring-board-1.jpg](double-l-ring-board-1.jpg): the 5x5 example and its answer, puzzle 1 (8x8), and the top of puzzle 2.
- [double-l-ring-board-2.jpg](double-l-ring-board-2.jpg): the bottom of puzzle 1, puzzle 2 (8x8), and text below.
- [rule.jpg](rule.jpg): the rules (遊び方), with the 5x5 example and its answer.

## Answer structure description

Same as L-Ring: the segments between neighbouring cell centres, as in Masyu. A crossing cell has all four of its segments. The edges fix the two loops on their own, because a loop always goes straight through a crossing.

### Canonical JSON structure

Answer to the example above:

```json
{
  "edges": {
    "h": [
      [1, 0, 0, 1],
      [0, 1, 0, 0],
      [0, 1, 1, 0],
      [1, 1, 0, 0],
      [0, 1, 1, 1]
    ],
    "v": [
      [1, 1, 0, 1, 1],
      [1, 0, 1, 1, 1],
      [1, 1, 1, 0, 1],
      [0, 1, 0, 0, 1]
    ]
  }
}
```

```
+-+ . v-+
| |   | |
+ +-v + +
|   | | |
+ +-#-+ +        # = crossing
| | |   |
^-#-+ . +
  |     |
. >-+-+-^
```

- `edges.h`: `rows x (cols-1)`. `1` = a segment between (row, col) and (row, col+1).
- `edges.v`: `(rows-1) x cols`. `1` = a segment between (row, col) and (row+1, col).

The two loops cross at R3C3 and R4C2. The up arrow at R4C1 has an up arm of 3 and a right arm of 2: the right arm passes straight through the crossing at R4C2 and turns at R4C3.

## Rules

1. Draw lines through cell centres, moving horizontally and vertically, to make exactly **two** closed loops with no branches. Not every cell needs a line.
2. A loop may cross only the **other** loop, never itself. At a crossing both lines go straight on to the opposite side of the cell (an overpass). Two loops never meet in a cell in any other way.
3. Every arrow cell has a line through it, and the line leaves the cell in the arrow's direction.
4. The line turns at a right angle in every arrow cell (so no crossing there). Each of the two straight **arms** leaving the arrow cell runs to that line's next turn. A crossing is not a turn: the arm runs straight through it. The arm in the arrow's direction is exactly 1 cell longer than the other arm.

### Success finishing criteria

- Every cell has 0, 2 or 4 segments. A cell with 4 is a crossing.
- Trace the lines, going straight through every crossing. They form exactly two closed loops.
- At each crossing, the horizontal and the vertical line belong to different loops.
- Every arrow cell has 2 segments at a right angle, one of them in the arrow's direction.
- For each arrow, an arm's length is the number of segments walked straight from the arrow cell until the line turns (crossings count as straight). The arm in the arrow's direction is 1 longer than the other arm.

## Puzzle Player

### Interactions

- **Drag to draw or erase**, Masyu-style as in L-Ring: press on a cell and drag through neighbouring cells. The first edge the drag crosses sets the mode. If that edge was already drawn, the drag erases; otherwise it draws.
- **Crossings:** drag straight across a cell that already carries a straight line on the other axis. The cell then has 4 segments. The board never refuses an edge. A cell with 3 segments, or 4 that aren't a straight crossing, is simply wrong (red with Errors on).
- **Appearance:**
  - Grid lines are dashed and thin, with a solid border, like the print.
  - Arrows are bold and filled, drawn under the lines.
  - Lines are a thick dark stroke between cell centres in the player's line style (`player-line` / `drawPlayerLine`), one ink colour for both loops.
  - **Overpass:** at a crossing the horizontal line is drawn whole and the vertical line breaks with a small paper-coloured gap on each side of it, so it reads as 立体交差.
- **Rules code:** a pure `doubleLRingRules.ts`, reusing `lRingRules.ts` helpers where they fit. Arm lengths walk straight through crossings. Loop tracing goes straight through crossings and counts the loops.
- **Errors on:**
  - An arrow whose L can no longer work is drawn red, as in L-Ring.
  - A cell with 3 segments, or with 4 that don't form a straight crossing, is marked with a red dot.
  - A closed loop that crosses itself is drawn red.
  - Once every line is closed, more than two loops are drawn red.

### Progress calculation

Same as L-Ring: `(satisfied arrows / all arrows) * 100`. An arrow is satisfied when its cell has two segments at a right angle, one in the arrow's direction, both arms reach a turn (crossings are passed through), and the arrow-direction arm is 1 longer. The two-loop rule is checked only for completion. A solved board reads 100%; a board with no arrows reads 0.

## Puzzle Editor

### Interactions

Same as L-Ring (`LRingEditor`, reused for type 68):

- Click a cell to cycle it: empty → ↑ → → → ↓ → ← → empty.
- Rows/Cols inputs resize the grid, keeping cells that still fit.
- The JSON textarea is the source of truth, synced both ways.
- **No format problems:** every rectangular grid of 0–4 is a valid layout.
- **Overridable misread warnings:** there are no arrows; an arrow points straight off the board.

## Puzzle Parser

- `double_l_ring` reuses the L-Ring parser pipeline and sets `puzzle_type = "double-l-ring"`, as `perfect_l_ring` does.
- **Grid:** a plain rectangular grid with **dashed** thin lines and a solid border: `rectify_board` (flattened) → `find_grid_lines`, L-Ring's lattice fit.
- **Board choice:** board 1's photo also shows the 5x5 example, its answer and the top of puzzle 2; board 2's shows the bottom of puzzle 1. The border detector must pick the one complete board.
- **Arrows:** Gemini through `cell_classify.classify_cells(recognizer, crops, [SymbolTarget(...)])`, codes 1–4, as in L-Ring. Crops come from `crop_cell`; the shared empty-cell test keeps blank cells out.
- **No digits:** no EasyOCR, not in `_OCR_TYPES`.
- **Validation:** `cells` is rectangular with values 0–4.
- **Samples:** hand-checked canons are saved as `double-l-ring-board-{1,2}.canon.json`. `tests/test_double_l_ring_parser.py` pins them with the Gemini reads stubbed, at full size and at 2000px.

## Android port

- **Player:**
  - `DoubleLRingEngine` ports `doubleLRingRules.ts`. It extracts and restores through `MasyuEngine`'s `h:`/`v:` keys, so answers sync with the web. Progress counts satisfied arrows; completion checks the two loops.
  - `LRingBoard` gains a `double` mode: it allows crossings, draws the overpass gap and the Errors marks above. `PlayScreen` routes type 68 to it.
- **Admin authoring:**
  - `DoubleLRingAuthoring` follows `LRingAuthoring` on a `ClueGridDraft`, sharing the `LRingEditor` screen and `LRingMiniBoard`.
  - Empty or a direction per cell; add or delete rows and columns.
  - Arrows that point off the board, and a board with no arrows, are overridable warnings.
  - In `AuthoringType` as `だぶるえるりんぐ` with `incubating = true`.
- **Not a picture puzzle:** no thumbnail and no preview.
- **Release:** the port ships with the next `/cut-release`.

## Solver

`player/solver/src/plugins/double-l-ring` proves uniqueness at create/edit (the auto-solve
gate) and stores the loops for the on-track check. It uses the SAT solver (`src/sat/`).
- L-Ring's encoding of the arms, with every segment on one of two loops. Where both pass
  through a cell, each goes straight on.
- That each is one loop is enforced lazily: a clause is added when an answer has more.
- As of 2026-12-28 no board is in production; the 2 printed ones are both unique (CP-SAT agrees)
  and settle in about 10 ms.

# Misc

## Coordinate convention

Same as L-Ring:
- Canon `cells[row][col]` is row-major.
- Player-entered segments use Masyu's keys, with value `1`:
  - `"h:row,col"` is the segment between (row, col) and (row, col+1).
  - `"v:row,col"` is the segment between (row, col) and (row+1, col).
- The persisted answer is `{edges: {h, v}}` as above.
