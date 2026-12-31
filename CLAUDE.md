# Git workflow

This is a solo project. Do not create pull requests or feature branches.

- Commit directly to `main` and push with `git push origin HEAD:main`. This is
  standing permission and applies even when a cloud session assigns a
  `ccr-…` working branch.
- Before pushing, run the fast checks that apply (unit tests for the changed
  module). If they can't run in the environment, say so before pushing.
- Pushing to `main` deploys to production. `.github/workflows/deploy.yml` runs
  `cdk deploy` for the database, assets and API stacks (the API stack includes the
  parser Lambda), then builds and deploys the web frontend. Treat every push as a
  production deploy: never tell the user the API, parser or frontend "still needs
  deploying" after a push, and don't push half-finished web/API/parser work.
- After pushing, don't wait on the deploy: no `gh run watch`, no polling the workflow
  run, no sleeping until it finishes. Report the push (and the run link if handy) and
  stop; the user follows the deploy. A step that needs the deploy done first (e.g.
  upserting a new `puzzle_types` row so the type appears only once its frontend is live)
  is handed to the user with the exact command, not run after waiting.
- The Android app is the one exception: it ships only through `/cut-release`.

# Board rendering

- Any board whose grid is divided into rooms by thick borders and where the player
  shades cells (LITS, Nuritwin, Nurimaze, Heyawake, Norinori, ...) fills shaded cells
  with the shared room shade: `ROOM_SHADE` in
  `player/frontend/src/components/boardColors.ts` on web, `BoardColors.ROOM_SHADE` on
  Android. Never a near-black like `#333`: it hides the room borders. Text on shaded
  cells is black. This applies to new puzzles and to Android ports of web boards.
- Board themes (XP cosmetics) recolor boards by role, not per board: web CSS in
  `player/frontend/src/cosmetics.ts` remaps SVG fill/stroke attributes, Android routes
  colors through `themed()` (`ui/theme/Cosmetics.kt`). So a board draws its neutrals
  with the shared literals listed there (white paper, `#222`-style ink, `#bbb`-style
  grid, `ROOM_SHADE`, pale highlights); a neutral outside those lists won't follow the
  theme. On web, colors go in SVG attributes, not `style`. On Android, a top-level
  color constant is a getter (`private val INK: Color get() = themed(Color(0xFF222222))`)
  so it follows a theme change. Each theme maps `ROOM_SHADE` to its own mid-tone shade.
- The player's loop or path on a loop/path board takes the chosen line style: on web
  tag its segments `className="player-line"`, on Android draw them with
  `drawPlayerLine` instead of `drawLine`. Error segments stay red.
- Puzzles whose player input is "shade or mark cells" (empty / shaded / marked: LITS,
  Nurikabe, Nuritwin, Nurimaze, ...) share one interaction on Android: tap cycles
  empty -> shaded -> marked -> empty, with no paint-mode chips and no drag. To port
  one, make its engine implement `ShadeMarkEngine` (`puzzle/ShadeCycle.kt`) —
  override `shadeGroup` when a tap covers a room or some cells take no input — and
  wire its board's `onTapCell` to `vm::tapShadeCell`. Don't hand-roll a cycle.

# Parser clue OCR

- Every parser that reads plain number clues in grid cells goes through
  `parsers/src/puzzle_parsers/cell_ocr.py` (`read_grid_clues` / `read_cells`) on
  EasyOCR, not Gemini. All sources use the same Nikoli font, so crop margins, the
  empty-cell test and glyph handling are shared. The only per-puzzle settings are
  the puzzle's clue rules: `allow_multi_digits` (`False` only where clues are
  single digits by rule: combo_sudoku, unequal_sudoku, zigzag_sudoku, diagonal_sudoku, joint_sudoku, diff_one_sudoku, arrow_sudoku, akari, shakashaka, sukoro,
  slitherlink, hashi, minus_room, staring_arrows_2; plain sudoku only on a 9x9, multi-digit on 16x16 to 30x30;
  framed_sudoku reads single-digit givens and multi-digit cage sums),
  `allow_zero` (0 is a clue), `max_value` and `allow_question` (a `?` is a clue,
  told by its shape; chain_block). Tune OCR in `cell_ocr.py` /
  `EasyOcrBackend` for everyone, not per parser. A parser whose digits are not dark
  on light (white on black, on a disc) converts its crop to dark-on-light first.
- Gemini stays only for cells EasyOCR can't represent: arrows, symbols, two
  numbers per cell, circled vs plain numbers (pencils, yajilin, nurimaze,
  hell_golf, kakuro, slalom). Those cells go through
  `cell_classify.classify_cells(recognizer, crops, targets)` with its target
  types (`DualIntegerTarget`, `DirectedIntegerTarget`, `SymbolTarget`, ...);
  no parser builds its own montage, prompt or empty-cell test. Blank a crop
  to white to keep a cell out. The same contract tests enforce it.
- Every sudoku-family parser (`sudoku`, `*_sudoku`) finds relay label cells (a boxed
  letter whose digit is carried from another question, see `docs/relay`) with
  `relay_labels.find_relay_labels` on its givens' cells before reading digits, and
  passes them as `relay_labels=` to `read_cells` / `read_grid_clues`, which blank them.
  Tune the label test in `relay_labels.py` for everyone. The same contract test
  enforces it.
- Such a parser's type id must be in `_OCR_TYPES` in `parsers/lambda_handler.py`.
  `parsers/tests/test_cell_ocr_contract.py` enforces both rules.
- Every parser crops a cell with `cell_ocr.crop_cell(image, y1, y2, x1, x2,
  margin=...)`, never by slicing the board with its grid lines; the margin
  (0 for a full cell) is the only per-puzzle choice. The same contract test
  enforces it.

# Parser room walls

- Every parser of a board divided into rooms by thick walls reads them with
  `grid_utils.classify_border_thickness(warped_gray, grid)`; no per-parser
  wrapper or width measurement. Tune it there for everyone.
  `parsers/tests/test_wall_contract.py` enforces it.

# Parser curved pages

- Every board found with `grid_utils.rectify_board` is flattened: it calls
  `flatten.flatten_board`, which straightens a curved page or leaning scan
  and returns the plain four-corner warp when the board is flat or its traced
  lines don't reach the border with about a cell per gap. No parser calls
  `flatten_board`, passes `flatten=False`, or traces or remaps lines itself;
  `parsers/tests/test_flatten.py` enforces it. Tune tracing in `flatten.py`
  for everyone. After a change there, every parser's samples must still read
  the right size, at full and Android size (2000px long side).
- Skeleton puzzle is the exception: its board has no rectangular border and
  lines too sparse for the trace, so it skips `rectify_board` and builds its
  lattice locally from the corners of the regions the grid encloses (see
  `skeleton_puzzle/grid_detector.py`). It warps and remaps nothing.
- Big-nonogram clue strips (`nonogram_strips`) are the other exception: a strip
  shows the board's border on one side only, so it skips `rectify_board` and
  traces its own grid lines band by band from the board side (see
  `nonogram_strips/geometry.py`). It measures line widths only to find the
  every-5th thick lines, not walls (exempt in `test_wall_contract.py`).
- Color nonogram is the last exception: colored clue blocks and dashed clue lines hide the
  board's border, so it skips `rectify_board`, links the closed playable cells into a
  lattice, and follows the clue areas outward from it (see
  `color_nonogram/grid_detector.py`).

# Authoring room-based puzzles

- A room-based editor (web or Android admin) may hold layouts that aren't valid
  rooms mid-edit — an L-shaped room, a half-drawn wall, two clues in one room.
  Edit walls freely; never refuse or silently "fix" an edit because of the shape
  it leaves. List these format problems and mark them on the board.
- Format problems are a hard block on creating or saving the question: no
  "Create anyway". The API enforces it too, in `semanticChecks`
  (`player/api/src/lib/schema.ts`). Misread warnings (a clue too big for its
  room) stay overridable.
