# Number Skeleton (ナンスケ, Nansuke)

**Puzzle Type ID:** 69

The number version of [Skeleton Puzzle](../skeleton-puzzle/skeleton-puzzle.md): fit a list of numbers into a crossword-style grid, one digit per cell.

## Question structure description

A rectangular grid of white cells and black blocks, drawn like the print:
- Thin lines between all squares.
- A thick outer border.
- Black squares are blocks: nothing goes there.

Beside the board (left of it in the magazine, below it on the rules page) is the **number list**, grouped by digit count under boxed headers (②, ③, ④, ⑤, …).
- Each entry is a number of 2 or more digits, printed as digits. `0` can appear, including first, e.g. `402` or `86420`.

A **slot** is a maximal straight run of 2 or more white cells, across (left → right) or down (top → bottom). Every number goes in exactly one slot.
- A white cell can be a run of 1 in one direction: it then holds a digit of the slot through it in the other direction only.

### Canonical JSON structure

The rules page example (5x5):

```json
{
  "cells": [
    [1, 1, 0, 0, 1],
    [0, 1, 1, 1, 1],
    [1, 0, 1, 0, 1],
    [1, 1, 1, 1, 0],
    [1, 0, 0, 1, 1]
  ],
  "numbers": ["15", "35", "51", "53", "153", "315", "513", "1353", "5315"]
}
```

- `cells`: `rows x cols` integers. `1` = a white cell, `0` = a black block.
- `numbers`: the number list in print order, as digit strings (strings, so leading zeros survive). The same number may appear twice; each copy fills its own slot.

A board is well formed when its slots and numbers match: the number of slots of each length equals the number of list entries with that many digits. The editor marks a mismatch as a format problem.

### Sample images

- [number-skeleton-example.jpg](number-skeleton-example.jpg): the rules page.
  - The 5x5 example board (例題) is shown with its number list below it and the answer (答え) underneath.
  - A fold shadow greys part of the example board.
  - It documents the rules; it is not a parser sample.
- [number-skeleton-board-1.jpg](number-skeleton-board-1.jpg): puzzle 1, a 9x9 board.
  - Its list (3 to 5 digits) is to the left of it.
  - The top of puzzle 2 shows below it, and a thumb covers the left edge.
- [number-skeleton-board-2.jpg](number-skeleton-board-2.jpg): puzzle 2, a 10-column by 12-row board.
  - Its list (2 to 5 digits) is to the left of it.
  - Above both sit the bottom of puzzle 1's board and the tail of its list. These belong to puzzle 1, not puzzle 2.

## Answer structure description

The numbers the player has placed, each with its slot.

### Canonical JSON structure

The answer to the example above:

```json
{
  "placements": [
    { "number": 2, "r": 0, "c": 0, "dir": "across" },
    { "number": 8, "r": 1, "c": 1, "dir": "across" },
    { "number": 7, "r": 3, "c": 0, "dir": "across" },
    { "number": 3, "r": 4, "c": 3, "dir": "across" },
    { "number": 0, "r": 0, "c": 1, "dir": "down" },
    { "number": 4, "r": 0, "c": 4, "dir": "down" },
    { "number": 5, "r": 1, "c": 2, "dir": "down" },
    { "number": 6, "r": 2, "c": 0, "dir": "down" },
    { "number": 1, "r": 3, "c": 3, "dir": "down" }
  ]
}
```

- `number`: the index into the canon's `numbers`.
- `r`, `c`: the slot's first cell.
- `dir`: `"across"` or `"down"`.
- Each number index and each slot appears at most once.

## Rules

1. Place every number of the list in the white cells, one digit per cell, reading left → right or top → bottom.
2. Each slot (run of 2+ white cells) holds exactly one number of its length, and each number fills exactly one slot.
3. Where an across slot and a down slot cross, both numbers have the same digit in the shared cell.

### Success finishing criteria

- Every number is placed, so every slot is filled.
- At every crossing cell, the across and down numbers agree.

The puzzle intends one solution, but any placement meeting these rules counts as solved.

## Puzzle Player

### Interactions

Same model as Skeleton Puzzle:
- **Select a slot:** tap a white cell to select a slot through it. A cell in both an across and a down slot selects across first; tapping it again switches to down.
  - The selected slot is highlighted.
- **Place a number:** the picker lists the numbers that could go in the selected slot. A number is listed when:
  - its length matches the slot;
  - it is still unused (a duplicate entry counts separately);
  - it agrees with every digit already in the slot from crossing numbers.

  Tapping a number places it, and its digits fill the slot. A placement never clashes with a crossing number.
- **Clear:** when the selected slot holds a number, the picker shows a **Clear** action that removes it. Digits in crossing cells that belong to crossing numbers stay.
- Undo/Redo like the other boards.
- Appearance:
  - The board is drawn like the print:
    - white cells with thin `#bbb`-style grid lines;
    - black blocks filled with the board ink `#222` (it follows board themes; this is not a room board, so `ROOM_SHADE` doesn't apply);
    - a thick `#222` outer border.
  - Digits are drawn centred in each cell, in black.
  - The **number list** sits below the board, grouped by digit count like the print (2桁, 3桁, 4桁, …). Placed numbers are struck through.
  - There is no Errors-mode colouring: placements can't clash, so there is nothing to mark red.
- Web rules live in `numberSkeletonRules.ts` (`findSlots`, `candidates`, `boardGrid`, `isSolved`, `formatProblems`), with `numberSkeletonRules.test.ts`.
- Player-entered values are keyed `p:<slot>` (see Coordinate convention).

### Progress calculation

`(white cells holding a digit / all white cells) * 100`. A cell holds a digit when at least one placed number covers it. A board with no white cells reads 0.

## Puzzle Editor

### Interactions

- **Cells:** click a square to toggle white ↔ black. Rows/Cols inputs resize the grid, keeping squares that still fit (new squares are white).
- **Numbers:** a text area with one number per line, in print order. Spaces are ignored. A blank line is skipped.
- The editor shows every slot's length in a faint corner number, so slot/number mismatches are easy to find.
- **Format problems** block creating or saving, matching `semanticChecks` in the API:
  - slots and numbers don't match by length, e.g. "3 slots of length 5 but 4 numbers of 5 digits";
  - an entry under 2 digits;
  - an entry containing something other than the digits 0–9.
- **Overridable misread warning:** a white cell in no slot (a white cell boxed in by blocks or the border on all four sides).
- The JSON textarea is the source of truth, synced both ways.

## Puzzle Parser

Implemented in `parsers/src/puzzle_parsers/number_skeleton/`. Grid lines are **solid**: thin inside, a thick outer border.

1. **Board.**
   - `grid_utils.rectify_board` finds and flattens the board (curved pages included).
   - When a photo shows more than one board, the parser reads the largest one that is fully in view: puzzle 2 in board-2, puzzle 1 in board-1.
   - The lines are found with the shared `find_grid_lines` (solid lines).
2. **Blocks.** A square is a block when the middle of its crop (`cell_ocr.crop_cell`, margin 0.25) is dark. The cut sits midway between the two brightness clusters of all squares (`split_dark`), so a grey fold shadow or a dim photo still splits white from black. Clusters under 60 levels apart mean no blocks.
3. **Number list.**
   - The list is printed text, not cell clues, so `read_grid_clues` / `_OCR_TYPES` don't apply.
   - The parser crops the page beside the board: left of it, from a little above its top to a little below its bottom. Puzzle 1's list tail above puzzle 2 stays out.
   - The crop goes to Gemini (`recognize_image`) in one call. It returns the entries under the length headers in print order, and skips the boxed header digits and the puzzle number.
   - If that crop returns no list (a board with its list below it), the area below the board is tried.
   - The editor's slot/number check catches a dropped, merged or misread entry.
4. **Validation.** `validate()` checks that `cells` is rectangular 0/1, every entry is 2+ digits, and slots and numbers match by length.
5. **Samples.**
   - `number-skeleton-board-{1,2}.canon.json` are hand-checked against the photos and solved (CP-SAT) for a unique solution.
   - Both boards read exactly at full size and at 2000 px, and live Gemini read both lists exactly.
   - `tests/test_number_skeleton_parser.py` pins both masks at full size and at 2000 px, with the list read stubbed.
   - The rules page doesn't parse: `rectify_board` picks another rectangle on that busy page.

## Android

### Player

- `NumberSkeletonEngine` ports `numberSkeletonRules.ts` (`NumberSkeletonRules`), with the same slot order and `p:<slot>` keys.
- `NumberSkeletonBoard` draws the board in a `ZoomableBoard`, with the same look as web. Below it sit the picker chips (and Clear) and the grouped number list.
- Each pick goes through `putUserValues` as one atomic change, which is also one undo step.

### Admin authoring

- `NumberSkeletonAuthoring` works on the canon itself:
  - tap a square to toggle white / black;
  - numbers go in a text field, one per line;
  - rows and columns can be added or removed at any edge (`GridEdgeControls`).
- `formatProblems` ports the web editor's; `problems` adds the "cell in no slot" warning.
- `NumberSkeletonMiniBoard` is the batch tile: white and black squares, framed red when the draft has problems.

### Thumbnail

Not a picture puzzle: no live preview and no solved thumbnail.

## Solver

Shared with Skeleton Puzzle: see [its Solver section](../skeleton-puzzle/skeleton-puzzle.md#solver).

# Misc

## Coordinate convention

Canon `cells[row][col]` is row-major, with (0, 0) the top-left square.
- Slots are numbered in a fixed order from the canon alone: every across slot in reading order (row by row, left to right by starting cell), then every down slot in the same order. This is the same as Skeleton Puzzle.
- Player-entered values are keyed `"p:<slot>"`, and the value is the placed number's index + 1, for example `"p:3": 5`.
- The persisted answer is `{placements: [...]}` as above.
