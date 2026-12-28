# Three-way Road (サンサロード)

**Puzzle Type ID:** 56 (incubating)

A reader-invented type by 齋藤スバル, five puzzles in one magazine issue, titled サンサロード
(仮題, provisional title). It joins [Kuralin](../kuralin/kuralin.md)'s majority circles (as
[Tetro Chain K](../tetro-chain-k/tetro-chain-k.md) does, whose conventions it follows) to a
shaded network: the white cells form one connected road that only forks (三叉, three ways)
at the ▽ cells.

## Question structure description

A grid of `height` rows × `width` columns with **solid** thin grid lines and a thick outer
border, no rooms. It holds two kinds of clue:

- **▽ (triangle)** — an outlined down-pointing triangle centred in a cell.
- **Circles** — small circles in three colours, white (○), black (●) and gray (halftone ◍),
  exactly as in Kuralin. A circle never sits at a cell centre: it is on an **edge midpoint**
  (touching the 2 cells either side) or on an interior **grid corner** (touching 4 cells).
  None of the samples has a circle on the outer border.

Circle positions use Kuralin's **doubled coordinates**: cell `(r, c)` has its centre at
`(2r+1, 2c+1)`.

| Circle position | Parity of `(dr, dc)` | Cells touched |
| --- | --- | --- |
| Cell centre | odd, odd | **not allowed** |
| Vertical edge midpoint | odd, even | `((dr-1)/2, dc/2 - 1)` and `((dr-1)/2, dc/2)` |
| Horizontal edge midpoint | even, odd | `(dr/2 - 1, (dc-1)/2)` and `(dr/2, (dc-1)/2)` |
| Grid corner | even, even | the 4 cells `(dr/2 - 1 or dr/2, dc/2 - 1 or dc/2)` |

Valid circles satisfy `1 ≤ dr ≤ 2·height − 1`, `1 ≤ dc ≤ 2·width − 1`, at least one of `dr`,
`dc` even, and no two share a position.

### Canonical JSON structure

Puzzle ① ([board-three-way-road-1.canon.json](board-three-way-road-1.canon.json)):

```json
{
  "width": 6,
  "height": 6,
  "triangles": [[0, 3], [2, 0], [2, 2], [4, 2]],
  "circles": [
    {"dr": 4, "dc": 9, "color": 1},
    {"dr": 7, "dc": 8, "color": 2},
    {"dr": 10, "dc": 1, "color": 0},
    {"dr": 10, "dc": 10, "color": 1}
  ]
}
```

- `width`, `height`: positive integers.
- `triangles`: list of `[row, col]` cells holding a ▽. No duplicates.
- `circles`: Kuralin's circle list. `dr`, `dc`: doubled coordinates; `color`: `0` white (○),
  `1` black (●), `2` gray (◍).

### Sample images

- [board-three-way-road-1.jpg](board-three-way-road-1.jpg): the rule example's answer (top
  right, a finger over the question) above puzzle ① (6×6), with the top of ② below.
- [board-three-way-road-2.jpg](board-three-way-road-2.jpg): the bottom of ① above puzzle ②
  (8×8), with the top of ③ below.
- [board-three-way-road-3.jpg](board-three-way-road-3.jpg): the bottom of ② above puzzle ③
  (8×8).
- [board-three-way-road-4.jpg](board-three-way-road-4.jpg): puzzle ④ (10×10), with the top
  of ⑤ below.
- [board-three-way-road-5.jpg](board-three-way-road-5.jpg): the bottom of ④ above puzzle ⑤
  (10×10).
- [rules.jpg](rules.jpg), [rules-example.jpg](rules-example.jpg): the title, the rules and
  the 5×5 example with its answer.

Each board, transcribed by hand (`<sample>.canon.json`, `board-three-way-road-example` for the
example) and solved by exhaustive search under the rules below, has exactly one solution
(`<sample>.solution.json`, `cells`: 1 = black). The example's matches the printed answer.

## Answer structure description

Tetro Chain K's (and Half-Full Paint's) per-cell state grid.

### Canonical JSON structure

Answer to the rule example:

```json
{
  "states": [
    [0, 0, 0, 0, 0],
    [0, 1, 1, 1, 0],
    [0, 0, 0, 0, 0],
    [0, 1, 0, 1, 1],
    [0, 0, 0, 1, 1]
  ]
}
```

- `states`: `height × width`. `0` = unset, `1` = shaded (black), `2` = dot (marked white).
  Only `1` counts as black for the rules; ▽ cells are always `0`.

## Rules

From the magazine (translated):

1. Shade some cells black.
2. A circle compares the cells it touches: a black circle (●) means more of them are black
   than white, a white circle (○) more white than black, a gray circle (◍) as many black as
   white.
3. Every ▽ cell is white, and exactly **3** of its orthogonal neighbours are white. Every
   other white cell has exactly **2** white orthogonal neighbours.
4. All white cells are orthogonally connected.
5. No 2×2 block is entirely white.

Black cells may form 2×2 blocks. A ▽ on the border has only 3 neighbours, so all of them
are white; a ▽ in a corner can never be satisfied.

### Success finishing criteria

Treat every cell not set to black (`1`) as white. The board is solved when:

- no ▽ cell is black;
- every white ▽ cell has exactly 3 white neighbours and every other white cell exactly 2;
- the white cells form one orthogonally connected group (at least one white cell);
- no 2×2 block is all white;
- every circle's count holds (○: white > black, ●: black > white, ◍: equal).

## Puzzle Player

### Interactions

Tetro Chain K's shade/dot interaction:

- **Left-click** a cell to cycle: empty → black → marked (dot) → empty. **Right-click**
  cycles backward: empty → dot → black → empty. No drag.
- ▽ cells take no input.
- **Errors: On** (`liveValidate`), counting marked and ▽ cells as white, black as black,
  empty as undecided:
  - a circle is outlined red when all its cells are decided and its count fails, or when it
    can no longer hold (e.g. a ○ whose black cells already reach half);
  - a ▽ or marked cell is outlined red when its decided white neighbours exceed its target
    (3 / 2) or its white plus undecided neighbours fall short of it;
  - a 2×2 block of decided white cells is tinted red.
- Rules live in `threeWayRoadRules.ts` with `threeWayRoadRules.test.ts`, reusing Half-Full
  Paint's state constants, `circleCells` and `"col,row"` value helpers as Tetro Chain K does;
  the Android engine ports them.

### Appearance

- Solid thin grid lines and a thick solid border, as printed.
- Shaded cells fill `#555`, as Tetro Chain K (no rooms, so not `ROOM_SHADE`); dotted cells
  show a small gray dot.
- ▽ drawn centred in its cell as an outlined triangle (~0.6 × pitch wide), in black.
- Circles drawn on top of everything at their doubled coordinates with Tetro Chain K's
  white halo, so a black circle reads on a shaded cell.
- Not a picture puzzle: no preview panel, no solved thumbnail.

### Progress calculation

`(non-▽ cells shaded or dotted / non-▽ cells) * 100`.

## Puzzle Editor

### Interactions

- A click snaps to the nearest half-cell point:
  - a **cell centre** toggles a ▽ in that cell;
  - an **edge midpoint or interior corner** cycles a circle, as Tetro Chain K:
    none → ○ → ◍ → ● → none.
  The outer border is never a target.
- Add / remove a row at the bottom and a column at the right (+/− buttons), keeping clues
  that stay in bounds.
- Emits the canon JSON on every edit; the modal's JSON textarea is the source of truth.

### Appearance

The player's board with no shading; only placed clues are drawn.

### Format problems (hard block, also in the API's `semanticChecks`)

- A ▽ out of bounds or listed twice.
- A circle off the board (which covers the outer border), at a cell centre (both
  coordinates odd), or sharing a spot with another circle.
- A ▽ and a circle can't clash: one is always at a cell centre, the other never.

### Misread warnings (overridable)

- No clues at all.
- A ▽ in a corner (it can never have 3 white neighbours).

## Puzzle Parser

`parsers/src/puzzle_parsers/three_way_road/`, Tetro Chain K's pipeline plus ▽ cells. No OCR
or Gemini, so the type id is not in `_OCR_TYPES`.

1. **Board:** `rectify_board` (flattened as every board is). Each photo shows parts of the
   neighbouring puzzles, and sample 1 the example's answer too.
2. **Grid:** the lines are **solid**: `find_grid_lines`, as Tetro Chain K.
3. **Circles:** the shared `lattice_circles.probe_lattice_circles`, but this magazine prints
   the circles small, at ~0.11 of the pitch (Kuralin's are ~0.18): the probe takes
   `radii=ring_probe.SMALL_RADII` (0.09–0.13) and samples colour from a 0.05-pitch disk so it
   stays inside the outline. Both are new keyword arguments whose defaults leave every
   other parser unchanged; adding the small radii to the shared list broke 11 other
   samples. On the samples (all three sizes) circles have ring support 1.0 and any other
   lattice point ≤ 0.71; the disk reads white ≥ 0.91, gray 0.45–0.69, black ≤ 0.28 against
   the shared 0.90 / 0.40 thresholds.
4. **Triangles:** per cell, `crop_cell(margin=0.15)` (keeps edge and corner circles out),
   ink below the local paper level, and the convex hull of the biggest blob: a ▽ when it
   covers ≥ 0.2 of the crop and reduces to 3 vertices. Measured: ▽ 0.49–0.55, empty ≤ 0.001.
5. **Validate:** the format checks above.

**Found while building:** sample 1 read 6x8 at 2000 and 1080px. The board's contour doesn't
close (finger, light lines), so the projection box is used; it spans puzzle 1's rows but the
wider puzzle 2's columns. `_interior_within` should shrink it to puzzle 1's inside, but only
took holes of ≥ 15% of the frame, and that inside is 14.4%. The floor is now the smaller of
15% of the frame and half the box (fixed for everyone in `grid_utils._interior_within`); the
full parser suite is unchanged by it. (Re-measuring the box's columns over its rows instead
fixed this sample but broke Mannequin Gate 2 sample 1, so it was dropped.)

Every sample reads exactly its hand-checked canon at full size, 2000px and 1080px
(`tests/test_three_way_road_parser.py`), and each canon has a unique solution.

## Android

### Player

`ThreeWayRoadEngine` ports the extractor, progress and validation (same `"col,row"` keys)
and implements `ShadeMarkEngine`, overriding `shadeGroup` so ▽ cells take no input. Circles
drawn with Kuralin's `drawKuralinCircle`, as Tetro Chain K.
`ThreeWayRoadBoard` taps go to `vm::tapShadeCell` (empty → black → marked → empty, no drag);
with Errors on it outlines the same broken clues as the web.

### Admin authoring

`ThreeWayRoadAuthoring` / `ThreeWayRoadEditor`, modelled on Tetro Chain K's: a tap snaps to
the nearest half-cell point, toggling a ▽ at a cell centre and cycling a circle at an edge
midpoint or corner, so no mode chips are needed. Rows and columns are added or removed at any
edge (`GridEdgeControls`; clues shift with the board). `ThreeWayRoadMiniBoard` for the batch
tile.
`formatProblems` and `problems` port the editor's lists (a board with no clues is flagged red).
Listed in `AuthoringType` as incubating, with `jp_label` サンサロード.

### Thumbnail

None (not a picture puzzle).

## Solver

`player/solver/src/plugins/three-way-road` proves uniqueness at create/edit (the auto-solve
gate) and stores the shading for the on-track check. It uses the SAT solver (`src/sat/`).
- A variable per cell; the ways on from each white cell are counted.
- That the road hangs together is enforced lazily: a clause is added when an answer falls
  apart.
- As of 2026-12-28 no board is in production; the 5 printed ones are all unique and settle in a
  few ms.

# Misc

## Coordinate convention

- Cells are `[row][col]`, row 0 at the top, col 0 at the left. `triangles` entries are
  `[row, col]`.
- Circles use doubled coordinates: cell `(r, c)`'s centre is `(2r+1, 2c+1)`.
- Player values: `"col,row"` → `1` shaded / `2` dot, unset omitted. Answer `{ states }`.
