# Question relay: parsing plan

Status: **proposed**. Scope: sudoku family only (types 1 sudoku, 2 combo, 29 unequal,
52 zigzag, 53 chain).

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
| Play mode | Not planned. The stored label cells keep it possible later without re-parsing. |

## Phase 1: parsers find label cells

Shippable on its own, and it also protects the normal batch upload, where a label
"B" could otherwise be read as an 8.

- A shared helper (in `cell_ocr.py`, next to `read_grid_clues`) finds label cells: an
  inner square of roughly 70% of the cell, with a small letter in its top-left corner.
  The square is found geometrically; the letter is read by EasyOCR restricted to A–Z.
  Tuned in one place for every parser, per the OCR rules in CLAUDE.md.
- The five sudoku-family parsers call it **before** reading digits; label cells are left
  `0` in `hints`.
- The parse response gets `relayLabels: [{ "label": "A", "r": 8, "c": 8 }]` beside
  `canon` (not in it). Combo sudoku uses whole-board coordinates (subboard `y + r`,
  `x + c`), so one cell has one address however many subboards share it.
- The batch upload shows "this board has relay labels: use the relay tool" when the
  field is non-empty.
- A contract test, like `test_cell_ocr_contract.py`, checks that every sudoku-family
  parser calls the helper. The three photos become parser samples, read at full and
  Android size.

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
  FOREIGN KEY (src_collection) REFERENCES puzzle_collections(id)
);
```

- A puzzle may appear in more than one group; nothing requires it to be in only one.
- A label's digit is not stored: it is the given in the `in` member's canon (and the
  cell's digit in both members' saved solutions).
- Roles: in each letter's pair, the board earlier in the chain is `out` and the later one
  is `in`. An `out` label with no partner yet is allowed: it is how the last board of a
  batch (Q166's C) waits for the next question.
- No foreign keys into `puzzle_questions` are needed: puzzles are only soft-deleted, so a
  member id always resolves. A reader skips deleted members.

Applied with `CREATE TABLE` through `db.sh` and recorded in `schema.sql`, as in
`docs/auto-solve/plan.md`. The table must exist before the API that uses it is pushed.

### Endpoints (admin only)

- `POST /relay-groups` `{ srcCollection, name?, members }`. Refused unless every puzzle
  exists, is live and is in `srcCollection`, and the collection is not sealed. It also
  checks the chain against the saved solutions: for every letter with both roles, the
  two cells hold the same digit in the two solutions, and the `in` cell is a given of
  that digit in the canon.
- `GET /relay-groups?srcCollection=` and `GET /relay-groups/:id` (members, their labels,
  their solutions).
- `PATCH /relay-groups/:id`: append members (continuing a chain later); same checks.
- `DELETE /relay-groups/:id`: removes the grouping only; the puzzles stay.

Existing puzzle operations (edit, move, delete) are not guarded: the puzzles stand alone.
`GET` reports a member that no longer fits (deleted, moved out of the collection, or its
`in` given edited away) so the admin can see it.

## Phase 3: the relay page

Usable on a phone, like the strip page (reorder by up/down buttons, not drag).

1. **Set up.** Pick the collection (required, not sealed) and optionally a group name.
   Optionally continue an existing group of that collection: its unpaired `out` labels
   and their digits are loaded from the saved solutions.
2. **Add images.** One question per image. Each card shows the photo, a type picker
   (defaults to the previous card's type) and its place in the order. The question
   number is read with the existing `puzzleHeader` parser mode to sort the cards
   initially; the admin can reorder.
3. **Parse.** Each card is parsed by its own type's parser, a few at a time (the same
   concurrency limit as the batch upload).
4. **Review.** Each board is shown with its label cells marked. The board is edited in
   the existing visual editor (`PuzzleEditorModal`); labels in a small list beside it
   (letter, row, column: add, remove, change).
5. **Link** (in a worker, with `@puzzle/solver`; pure logic in `utils/relay.ts`):
   - Check the labels against the order: each letter is on at most two boards; the
     earlier is `out`, the later `in`. Anything else is a format problem and blocks
     creating.
   - Repeat until nothing changes: solve every board that is unique with its current
     givens; read its label digits; write each into the partner board's cell as a given.
   - Each board ends as **solved**, **waiting** (an `in` label whose digit is not known
     yet), **conflict** (two boards each unique on their own disagree on a label: one of
     them was misread) or **no solution** (a misread).
   - Order does not affect the digits (a label holds the same digit on both boards); it
     only sets the roles.
6. **Create.** Each board is created through the existing create endpoint, with the
   carried digits as givens, so the gate checks it as usual (timeouts can be overridden
   as in the batch upload). Then `POST /relay-groups`. If that call fails, the puzzles
   exist and the page offers "retry grouping" without re-creating them.

A misread on board *i* can give a wrong digit that still leaves board *i+1* unique; the
conflict check only catches it when both boards are unique alone. The review against the
scan stays the real check.

## Tests

- Parser: label detection on the three samples (cells and letters), at full and Android
  size; the contract test.
- `utils/relay.ts` (Vitest): roles from order, the fixpoint, conflicts, waiting boards,
  continuation from loaded `out` labels. The hand-transcribed Q164–166 boards are a
  fixture.
- API: every refusal of `POST`/`PATCH /relay-groups`, and `GET` reporting members that
  no longer fit.

## Order of work

1. Phase 1 (parsers): ships alone.
2. Phase 2 table, applied by hand, then the API.
3. Phase 3 page; continuing an existing group can follow as a second step.

## Open questions

- UX step b said "prompt labels" before parsing. This plan finds labels during the parse
  and shows them at review. Was something meant before the parse (e.g. the admin marking
  label cells on the photo)?
- An `in` label whose source question was never photographed: allow the admin to type the
  digit (stored as an `in` label with no partner), or require the source board?
