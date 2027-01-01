# Question relay: parsing and play plan

Status: Phases 1–4 **done** (Phase 4, relay play mode: web and API live; Android in the next `/cut-release`). Scope: the sudoku family (every
`sudoku` / `*_sudoku` parser: sudoku, combo, unequal, zigzag, chain, diagonal, joint,
framed, calc, diff-one and arrow sudoku).

## What a relay is

A magazine prints N consecutive questions as a chain. A cell of question *i* is marked
with a small boxed letter (A, B, C, ...), and the same letter marks a cell of question
*i+1*. The two cells hold the same digit: the reader solves *i*, reads the digit and
carries it into *i+1*. The questions in a chain can be different sudoku types.

Samples: `relay-164.jpg` (A out), `relay-165.jpg` (A in, B out),
`relay-166.jpg` (B in, C out to Q167, not photographed).

What the chain does to uniqueness, checked on hand-transcribed boards:

| Board | Solutions alone | With the carried digit | Gives |
|---|---|---|---|
| Q164 | 1 | n/a | A = 1 |
| Q165 | **2** | 1 | B = 9 |
| Q166 | 1 | 1 | C = 6 |

So a board may need its carried digit to be unique (Q165), or may not (Q166). The plan
must handle both.

## Decisions

| Topic | Decision |
|---|---|
| Tool | A dedicated web admin page, `/admin/relay`, like `/admin/nonogram-strips`. Web only. It reuses the existing per-type parsers; nothing about reading a board is forked. |
| Types | Sudoku family only for now. The admin picks each board's type by hand. |
| Saved puzzles | Each board is saved as an ordinary puzzle of its own type, with the carried digit as a normal given, **always** (even when the board is unique without it, like Q166). Every client plays it unchanged. |
| Grouping | One table: group id, collection id, and the ordered question ids with their label cells. A puzzle may be in more than one group. No relay across collections. |
| Play mode | Phase 4: a later question is locked until the one giving it its digits is solved; the chain's completion gets its own celebration. No prize answer (the magazine's "sum of A to N"). |

## Phase 1: parsers find label cells (done)

Shippable on its own, and it also protects the normal upload, where a label "B" could
otherwise be read as an 8.

- `parsers/src/puzzle_parsers/relay_labels.py` finds label cells from their shape on a
  whole-cell crop: the square's right and bottom sides, its top side right of the letter
  and its left side below it, an empty middle, and the letter as a separate mark in the
  top-left corner. That last test keeps out giant sudokus' answer boxes (a closed square,
  no letter). The letter is read by EasyOCR, restricted to A–Z
  (`OcrBackend.recognize_letters`); `"?"` when unread.
- Every sudoku-family parser calls `find_relay_labels` on its givens' cells **before**
  reading digits and passes the result to `read_cells` / `read_grid_clues`
  (`relay_labels=`), which blank those cells: label cells read `0` in `hints`. Framed
  sudoku blanks them for its cage sums too (the letter sits where a sum would).
  `test_cell_ocr_contract.py` enforces it for every `sudoku` / `*_sudoku` package.
- `PuzzleParser.parse` collects what the parser found, and the parse response carries
  `relayLabels: [{ "label": "A", "r": 8, "c": 8 }]` beside `canon` (not in it). Combo
  sudoku uses whole-board cells: subboard `(x, y)` (in rooms) cell `(r, c)` is
  `(3y + r, 3x + c)`, so one cell has one address however many subboards share it.
- The batch upload and the New Question form show a notice listing the labels: their
  cells are blank, so the board may need the carried digit to have one solution.
- Lambda mode `relayLabels` (beside `nonogramStrip` and `puzzleHeader`) finds the labels
  of one photo before any type is picked: `rectify_board`, `find_grid_lines`, the same
  label test on every cell. It returns `grid: { rows, cols, cells }` (each cell's outline
  in the uploaded image's px, following the board's corners) and `labels`, or
  `grid: null` with a `reason` when no board or grid is found (its labels then come from
  the parse). It reads no digits.
- Relay pages draw arrows that touch the boards. On Q165 the arrow at the board's corner
  joined the border's contour and `rectify_board` took the wrong box. The shared border
  search now has a step for this (`grid_utils._find_border_via_axis_lines`: horizontal
  and vertical strokes only, each side fit as a straight line through the middle of the
  board's outline), and its full-resolution corner refinement no longer shrinks a
  well-inked board to a block of its rooms.
- Tests: `parsers/tests/test_relay_labels.py` reads the three samples (givens, labels,
  the `relayLabels` mode) at full and Android size, and checks that no other
  sudoku-family sample has a label. The givens are in `relay-16x.canon.json`.

## Phase 2: database and API

### Table

One table. A group only describes a chain: every member is a standalone puzzle with its
carried digit already a given, so nothing a puzzle needs lives here, and a label cell
can never hold a different digit than the given it became.

```sql
CREATE TABLE IF NOT EXISTS puzzle_relay_groups (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  src_collection INT          NOT NULL,
  name           VARCHAR(255) NULL,          -- e.g. "Q164–166"
  -- In chain order:
  -- [{ "puzzleId": "...",
  --    "labels": [{ "label": "A", "r": 8, "c": 0, "role": "in" | "out" }] }]
  members        JSON         NOT NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (src_collection) REFERENCES puzzle_collections(id)
);
```

**To apply** (once, from the repo root, with `player/api/.env.local` set up):

```sh
player/api/db.sh --file docs/relay/relay-groups.sql
player/api/db.sh "SHOW CREATE TABLE puzzle_relay_groups"   # check
```

`docs/relay/relay-groups.sql` holds the same statement. It is also recorded in
`player/api/schema.sql`.

- A puzzle may appear in more than one group; nothing requires it to be in only one.
- A label's digit is not stored: it is the given in the `in` member's canon (and the
  cell's digit in both members' saved solutions).
- Roles: in each letter's pair, the board earlier in the chain is `out` and the later one
  is `in`. An `out` label with no partner yet is allowed: it is how the last board of a
  batch (Q166's C) waits for the next question.
- No foreign keys into `puzzle_questions` are needed: puzzles are only soft-deleted, so a
  member id always resolves. A reader skips deleted members.

Until the table exists, the relay-group endpoints answer with an error that gives the command above;
nothing else uses it.

### Endpoints (admin only)

- `POST /relay-groups` `{ srcCollection, name?, members }`. Refused unless every puzzle
  exists, is live and is in `srcCollection`, and the collection is not sealed. It also
  checks the chain against the saved solutions: for every letter with both roles, the
  two cells hold the same digit in the two solutions, and the `in` cell is a given of
  that digit in the canon.
- `GET /relay-groups?srcCollection=` and `GET /relay-groups/:id` (members, their labels,
  their solutions).
- `PATCH /relay-groups/:id` `{ name?, append? }`: rename, or append members
  (continuing a chain later); the whole chain is checked again.
- `DELETE /relay-groups/:id`: removes the grouping only; the puzzles stay.

The chain check (`player/api/src/lib/relayGroups.ts`, `chainProblems`) refuses with 400
and a `problems` list; each problem is a hard block:

- a member missing, deleted, from another collection, not of a sudoku-family type, or
  listed twice;
- a label off the board, two labels on one cell, or one letter twice on a board;
- an orphan: an `in` label with no earlier `out` (its source board isn't in the chain),
  or an `out` label with no later `in` on any board but the last;
- a letter on more than two boards, or its roles against the order (the earlier board
  is `out`);
- a pair whose puzzles have no proven solution (`validation_status` other than
  `unique`), whose two solutions disagree at the cells, or whose `in` cell isn't a given
  of the carried digit.

Its test builds the sample relay (Q164–166) from `relay-16x.canon.json` and solves it
with the platform's solver.

Existing puzzle operations (edit, move, delete) are not guarded: the puzzles stand alone.
`GET` reports a member that no longer fits (deleted, moved out of the collection, or its
`in` given edited away) so the admin can see it.

## Phase 3: the relay page

Usable on a phone, like the strip page (reorder by up/down buttons, not drag).

1. **Set up.** Pick the collection (required, not sealed) and optionally a group name.
   Optionally continue an existing group of that collection: its unpaired `out` labels
   and their digits are loaded from the saved solutions.
2. **Add images.** One question per image. Each is sent to the `relayLabels` mode (and
   `puzzleHeader`, for the question number), a few at a time.
3. **Arrange.** Each card shows the photo with its labels drawn on it and a summary,
   e.g. "Q164: A", "Q165: A + B", "Q166: B + C". From these:
   - The page suggests an order by following shared letters from one board to the next,
     starting from the earliest letter (ties broken by question number). The admin can
     reorder.
   - The admin fixes labels on the photo: tap a cell to add a label, change its letter,
     move it or remove it.
   - The admin picks each board's type (defaults to the previous card's type).
   - Label problems are listed live, against the current order:
     - **Orphan label**: a letter on only one board. The board it pairs with must be in
       the set: either it wasn't uploaded, or its label wasn't found (add it by hand). An
       `in` orphan blocks parsing and creating. An `out` orphan on the **last** board is
       allowed (the chain continues in a later upload), but is still shown so it is a
       conscious choice. A label paired with a dangling `out` of the group being
       continued is not an orphan.
     - A letter on three or more boards, or on two cells of one board.
     - A pair whose `in` board comes before its `out` board in the order.
4. **Parse.** Each card is parsed by its own type's parser, a few at a time (the same
   concurrency limit as the batch upload).
5. **Review.** Each board is shown with its label cells marked. The board is edited in
   the existing visual editor (`PuzzleEditorModal`). The labels from step 3 are the ones
   used; the parse blanks those cells whatever it read there. If the parse's own label
   detection disagrees with them (a label found or missed), the card says so.
6. **Link** (in a worker, with `@puzzle/solver`; pure logic in `utils/relay.ts`):
   - Roles come from the order: in each pair the earlier board is `out`, the later
     `in`. The label problems of step 3 are re-checked; any left blocks creating.
   - Repeat until nothing changes: solve every board that is unique with its current
     givens; read its label digits; write each into the partner board's cell as a given.
   - Each board ends as **solved**, **waiting** (an `in` label whose digit is not known
     yet), **conflict** (two boards each unique on their own disagree on a label: one of
     them was misread) or **no solution** (a misread).
   - Order does not affect the digits (a label holds the same digit on both boards); it
     only sets the roles.
7. **Create.** Each board is created through the existing create endpoint, with the
   carried digits as givens, so the gate checks it as usual (timeouts can be overridden
   as in the batch upload). Then `POST /relay-groups`. If that call fails, the puzzles
   exist and the page offers "retry grouping" without re-creating them.

As built (`player/frontend/src/pages/RelayParse.tsx`, logic in `utils/relay.ts`, linking
in `workers/relayLink.worker.ts`):

- Steps 2 and 3 share one section: each board card has its photo (labels drawn on it:
  orange gives the digit, blue takes it), type, title, author, difficulty and labels.
  Tap a cell to add, rename or remove a label. A photo with no grid found takes labels by
  row and column instead.
- Review (step 5) is on the same cards: the parsed board, Edit, and any disagreement
  between the parse's labels and the arranged ones.
- Conflict: when a board has no solution with a carried digit but is unique alone, it
  and the board giving the digit are both marked, whichever was solved first.
- Continuing a saved relay (picked in step 1) is included: its untaken `out` labels and
  their saved digits are carried in, and the new boards are appended with
  `PATCH /relay-groups/:id`. Each carried letter must be on one of the new boards, and
  a letter the group already links can't be reused.
- Combo sudoku's stored width and height are `3 * max(x) + 9`: its subboard positions
  count rooms.

A misread on board *i* can give a wrong digit that still leaves board *i+1* unique; the
conflict check only catches it when both boards are unique alone. The review against the
scan stays the real check.

## Phase 4: relay play mode (done)

The magazine experience: you can't start question *i+1* until you have solved question
*i*, because you need its digit. The saved puzzles don't change (each still has its
carried digits as givens); relay mode is how the players present and gate them.

### The rule

- A puzzle is **locked** while any of its `in` labels comes from a puzzle the player
  hasn't solved (has no finished attempt of). That is the whole rule: it covers a puzzle
  in several groups, and a group continued in a later issue (its first new question
  waits for the old last one).
- **Solved** means what the players already count as solved: a finished attempt.
- The lock holds wherever the puzzle is opened: the collection list, the Play page by
  link, Focus, missions, anything that starts an attempt. A locked puzzle shows what to
  solve first ("Solve Q164 first: it gives A") with a link to it, not the board.
- Nothing is hidden on an unlocked board: by then the player has earned every digit it
  takes, so the carried given is shown, marked as carried (below).

### On the board

All eleven sudoku-family types, drawn by four shared boards on each platform
(web `SudokuBoard`, `GapSudokuBoard`, `ComboSudokuBoard`, `ChainSudokuBoard`; Android
the same four), so each gets one optional "relay cells" input:

- An `in` cell: its given drawn in a carried style, with the small letter in the corner
  as printed ("A"). Opening the board for the first time after it unlocked plays a
  short arrival animation on it (the digit flies in from the letter).
- An `out` cell: the small letter in the corner, empty until the player fills it, like
  any cell. Its digit is what travels on.
- Colors follow the board themes (CLAUDE.md): letters in the ink color, the carried
  given in the board's given color with a pale highlight from the shared list.

### In the collection

- A relay's members are listed together, in chain order, as one block: its name, a
  progress row ("6 / 14"), and each member with ✓ solved, ◐ started, ▶ playable or
  🔒 locked. A member also listed elsewhere (another relay) shows in each.
- After a solve that unlocks the next question, the solve dialog offers
  "Next in relay: Q165 →" (and says which letter it carried: "A = 1 carried to Q165").

### Completing a relay

When the last unsolved member of a relay is solved, the normal solve dialog gives way to
a relay celebration, clearly bigger than a normal solve:

- Full screen. The chain's boards appear as a row of small tiles (the mini boards the
  players already draw), linked by arrows with the letters on them.
- The path lights up tile by tile from the first question, each letter travelling along
  its arrow with its digit, ending in a burst (confetti) on "Relay complete".
- Below: the relay name, the number of questions, total time over the members.
- The relay's block in the collection gets a lasting completed look (gold border, ✓).
- A relay continued later (new questions appended) becomes incomplete again until the new
  ones are solved, and celebrates again then.

Web first, then Android with the same behavior (ships with the next `/cut-release`).

### Data

- Web: `GET /relay-groups?srcCollection=N` (exists) gives every relay of a collection
  with its members and labels. The players already know what the player has solved.
- Android (offline first): a Room table `relay_groups` (id, collection, name, members
  JSON), database version 5 with a migration. Filled by `downloadCollection` and
  refreshed by `refreshCollection` (the whole collection's groups replaced each time:
  they are tiny). Solved state comes from the local attempts, so locks and the
  celebration work offline; a solve made on another device unlocks after the usual
  progress pull.
- An older app that doesn't know relays plays every member unlocked, as today.

### XP and achievements

- Completing a relay pays a **bonus of half its questions' solve XP**, overall level only
  (`player/api/src/lib/relayPlay.ts`, counted like all XP, never stored). It shows in the
  solve report (`fromRelays`, `relaysCompleted`) and the Profile XP breakdown.
- A relay continued in a later issue: the bonus pays for the longest run of its first
  questions finished before the next question was added, so it never shrinks, and it
  grows (paying the difference) when the new questions are solved too.
- Achievement series "Relays completed" (category `relay`): 1 Baton Pass, 3 Relay
  Runner, 10 Anchor Leg.

### Where it lives (web)

- `utils/relayPlay.ts`: the lock rule, givers/takers, board cells, completion.
- `api/relayContext.ts`: a collection's relays, puzzles and the player's progress.
- `components/RelayCellLayer.tsx`: the marks and arrival animation, drawn by the four
  shared sudoku boards from `RelayCellsContext` (provided by Play only).
- `components/RelayCelebration.tsx`: the finale. Home shows the relay blocks and the
  lock dialog; Play shows the lock page, "Next in relay" and the finale.

### Where it lives (Android)

- `puzzle/RelayPlay.kt`: the same rules as `utils/relayPlay.ts` (unit-tested).
- Room `relay_groups` (database version 5, `MIGRATION_4_5`), filled by Home when a
  collection is opened online, by `downloadCollection` and by `refreshCollection`.
  `PuzzleRepository.relayContext` reads it with the local attempts, so locks, marks and
  the finale work offline. Play also asks the server once a session per collection.
- `ui/board/RelayCellLayer.kt`: `LocalRelayCells`, drawn by the four shared sudoku
  boards; `ui/screens/RelayPlayUi.kt`: the lock pane, the "Next in relay" card, the
  Home relay blocks and the finale.

## Tests

- Parser: label detection on the three samples (cells and letters), at full and Android
  size, through both the parsers and the `relayLabels` mode; the contract test.
- `utils/relay.ts` (Vitest): suggested order, orphan and other label problems, roles from
  order, the fixpoint, conflicts, waiting boards,
  continuation from loaded `out` labels. The hand-transcribed Q164–166 boards are a
  fixture.
- API: every refusal of `POST`/`PATCH /relay-groups`, and `GET` reporting members that
  no longer fit.

## Order of work

1. Phase 1 (parsers): ships alone.
2. Phase 2 table, applied by hand, then the API.
3. Phase 3 page; continuing an existing group can follow as a second step.
