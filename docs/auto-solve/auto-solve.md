# Auto-Solve: Registration Gate + Pedagogical Hints

Design doc. Status: **proposed**. Pilot puzzle type: **Sudoku (type 1)**.

## 1. Motivation

Two features, one shared foundation:

1. **Registration gate** — a puzzle that does not have exactly one solution must not be
   registrable. This catches broken puzzles (no solution) and ambiguous puzzles (multiple
   solutions) at onboarding time, and as a batch backfill over the existing library.
2. **Pedagogical hint** — when a player is stuck, suggest the *shallowest* next logical step
   on their **current** board, with an explanation ("R4C7 must be 4 — only candidate left in
   its box"), not just the answer.

These are **two decoupled systems** that share one per-type asset (the constraint model).

## 2. Background: how the platform works today (relevant facts)

- **Canon is question-only.** `schemas/canon/sudoku.json` and `SudokuCanon` are
  `{ hints: number[][] }` (9×9, `0` = empty). No solution is stored anywhere.
- **"Solved" today = full + no conflicts**, *not* "correct". Web: `SudokuBoard.tsx:154`.
  Android: `SudokuEngine.isComplete`. Neither checks against an intended solution, so a
  multi-solution puzzle would accept *any* valid completion.
- **Registration is structural-only.** `createPuzzle` (`player/api/src/handlers/puzzles.ts:102`)
  calls `validateCanon` (`player/api/src/lib/schema.ts:58`) — an AJV JSON-Schema check. Nothing
  verifies solvability or uniqueness.
- **Three languages.** API + web frontend are TypeScript; Android is Kotlin
  (`SudokuEngine.kt`); parsers are Python (Lambda).
- **Established per-type registry idiom** (the framework mirrors this exactly):
  - `player/frontend/src/progress/index.ts` — `ProgressCalculator` keyed by `puzzleType`.
  - `player/frontend/src/components/PuzzleBoard.tsx` — renderer registry keyed by `puzzleType`.
  - `parsers/lambda_handler.py` — `_parsers` dict keyed by type id.
- **Solver-adjacent infra already present:** conflict detection (`conflictCells`,
  `SudokuEngine.findConflicts`), candidate/pencil marks (`SudokuAnswer.notes`), and renderer
  prop-threading for `onComplete` / `liveValidate` (`renderers/sudoku.tsx`).

## 3. Design decisions (converged)

| # | Decision | Rationale |
|---|----------|-----------|
| D1 | **Two decoupled systems** — generic uniqueness gate + per-type hint ladder. | The gate generalizes (one engine, per-type encodings); teachable techniques do not (per-type vocabulary). |
| D2 | Gate does **not** require logical solvability. Uniqueness via search is enough. | User is comfortable with rare "give up" hints; don't reject valid-but-hard puzzles. |
| D3 | Hint = **shallowest firing technique** on the *current* board. Deepest rung needed = free difficulty score. | A good hint points at a cell *and* explains why; depth is a natural difficulty signal. |
| D4 | **Solver framework lives in TypeScript**, as a shared workspace package. | Gate runs at puzzle-create (TS Lambda); web hints import it directly (offline in-browser). Both share the constraint model + propagation. |
| D5 | Gate uses **count-to-2 backtracking** for the pilot. No SAT library yet (YAGNI). | Sudoku's space is trivial. Defer OR-tools/SAT until a hard type proves backtracking too slow. The *interface* is what must be right now. |
| D6 | **Hints run client-side** (web: TS import; Android: hand-written Kotlin port). | Offline + instant; matches Android's local-first model. Cost: propagation+ladder ported to Kotlin (not the gate, not the backtracker). |
| D7 | **Store the computed solution** in a new nullable `solution_repr JSON` column. | It's a free byproduct of the gate. Enables offline reveals + correctness checking on clients *without* porting a backtracker to Kotlin. Accept client-side extractability (casual platform). |
| D8 | **Feature-flag by registry.** A type with a registered solver plugin is gated; others bypass until their plugin lands. | Lets us ship Sudoku without touching the other 24 types. |
| D9 | **Backfill** writes `validation_status` + `solution_repr`; admin surfaces flagged puzzles for editorial review. Backfill *flags*, never blocks (can't un-ship live puzzles). | Existing library predates the gate. Distinguish `multiple` vs `none` — different editorial fixes. |

### Consequence worth banking (D2 + gate)

For a puzzle the gate certified **unique**, "full + no conflicts" *is* the one solution by
definition — so the existing completion check becomes **correct with zero client changes**.
The stored solution (D7) is therefore not needed for completion; its narrow jobs are
(a) offline reveal fallback and (b) early "you've made a mistake" detection.

## 4. Architecture

```
                         ┌───────────────────────────────────────────┐
                         │  @puzzle/solver  (new TS workspace package) │
                         │                                             │
                         │  SolverPlugin registry, keyed by puzzleType │
                         │   ├─ buildModel(canon) -> ConstraintModel   │  REQUIRED per type
                         │   └─ techniques: Technique[] (ordered ladder)│  GROWN over time
                         │                                             │
                         │  generic drivers:                           │
                         │   ├─ countSolutions(model, cap=2)  (gate)   │
                         │   ├─ solve(model) -> full solution          │
                         │   └─ nextHint(model, currentBoard) -> Step? │
                         └───────────────┬─────────────────┬───────────┘
                                         │ imported by      │ imported by
                          ┌──────────────▼──────┐   ┌───────▼───────────────┐
                          │ API Lambda (TS)      │   │ Web frontend (TS)     │
                          │  gate @ createPuzzle │   │  "Hint" button        │
                          │  backfill batch      │   │  offline, in-browser  │
                          └──────────────────────┘   └───────────────────────┘

                          ┌───────────────────────────────────────────────┐
                          │ Android (Kotlin) — hand-written port            │
                          │  propagation + technique ladder + nextHint()    │
                          │  reveal/correctness via shipped solution_repr   │
                          │  (NO backtracker, NO gate on device)            │
                          └───────────────────────────────────────────────┘
```

### 4.1 Core interfaces (`@puzzle/solver`)

```ts
// The per-type asset. buildModel is required; techniques grow over time.
interface SolverPlugin<Canon = unknown> {
  puzzleType: number;
  buildModel(canon: Canon): ConstraintModel;
  techniques: Technique[];            // ordered easiest -> hardest; [] is valid (gate-only)
}

// A constraint model the generic drivers understand. Kept deliberately abstract so
// non-grid types (Slitherlink edges, etc.) can implement it later.
interface ConstraintModel {
  variables(): Variable[];            // each with a finite candidate domain
  constraints(): Constraint[];        // predicates over variables
  // convenience for the pilot; generalized later:
  assign(v: VarId, value: number): ConstraintModel;
  isComplete(): boolean;
}

// A hint. Returned by the shallowest technique that fires on the current board.
interface Step {
  technique: string;                  // "naked-single", "hidden-single", ...
  focusCells: VarId[];                // which cell(s) to highlight
  eliminations?: { cell: VarId; digits: number[] }[];
  placement?: { cell: VarId; value: number };
  explanation: string;                // human-readable "why"
  depth: number;                      // ladder index -> difficulty signal
}

interface Technique {
  name: string;
  depth: number;
  apply(model: ConstraintModel, board: CurrentBoard): Step | null;
}
```

Generic drivers:

- `countSolutions(model, cap = 2)` → `0 | 1 | 2` (2 means "≥2, stopped early"). **Gate.**
- `solve(model)` → full solution (used at registration to produce `solution_repr`).
- `nextHint(model, currentBoard)` → run propagation, then walk `techniques` in `depth`
  order; return the first `Step` that fires, else `null` ("give up" / reveal fallback).
- `nextPlacement(puzzleType, canon, values)` → the player-facing sudoku hint: like
  `nextHint`, but a candidate-only step (locked candidates, naked pair) is applied to a
  scratch copy of the candidates (`withEliminations`) and the ladder runs again until
  it places a digit (technique `next-answer`). The clients highlight only that
  placement's cell, never its digit or a notes-only step. Ported to
  `SudokuHinter.nextPlacement`.

### 4.1.1 Types that bring their own classification (SAT)

`SolverPlugin.classify?(canon, budget)` replaces the drivers' backtracking over
`buildModel` in the gate (`gate.ts`), with the same contract (`"unknown"` once the budget
runs out). Number Link uses it: its rules force little before guessing, and
backtracking re-explores the same dead ends in every branch, so even a strong native
model (`plugins/number-link/model.ts`) didn't finish the 15x15s. Its `classify` takes
the native model's root deductions and hands the rest to a SAT encoding. Pencils does the
same for its 45x31 giants (`plugins/pencils/sat.ts`), and so does Nurimaze
(`plugins/nurimaze/sat.ts`).

The SAT solver is `player/solver/src/sat/solver.ts`: a small CDCL solver with no
dependencies, built like MiniSat 2.2 (two watched literals with blocker literals, all
clauses in one Int32Array arena, first-UIP learning with recursive minimization, VSIDS
with phase saving, Luby restarts, activity-ranked learnt-clause reduction on MiniSat's
schedule, clauses addable between solves, the gate's deadline). It is generic: a later
type that hits the same wall encodes its rules as clauses and reuses it. Uniqueness is
"solve, block that answer, solve again". Tested against brute force on random 3-SAT
(also with reduction and arena compaction forced on), model counting by blocking
clauses, pigeonhole and the deadline.

How it was tuned (2026-12, Number Link 15x15s): the gate's CNF was dumped and run
through CaDiCaL, MiniSat and CP-SAT. Our first version needed as many conflicts as
MiniSat but ran 5-7x slower per conflict (a learnt-clause store that was never reduced,
each clause a separate object). The arena, blockers and recursive minimization brought it
to ~20k conflicts/s; activity ranking on MiniSat's schedule needed far fewer conflicts
than LBD ranking. Did worse: Glucose LBD restarts, Glucose's reduction schedule, keeping
nearly every learnt clause, extra colour-support clauses, seeding edge variables first.
The encoding mattered as much as the engine: stating each path's direction (see
`docs/number-link`) cut CaDiCaL's time up to 7x on the hardest board.

Second round (2026-12-03), measured over 5 seeds x 13 boards (repeatable to ~1%) and,
against other solvers, over 5 random renumberings of the same CNF (a single numbering
can be lucky: MiniSat's 5.7 s on one board was 6.5-33.5 s over renumberings). Watch lists
became Int32Arrays with their own length counter (setting a JS array's length made V8
trim and regrow it): ~20% faster. After that we need fewer conflicts than MiniSat 2.2 on
every hard board and run 1.2-1.7x slower per conflict (JS vs C++), so the engine is at
MiniSat level. CaDiCaL still needs ~2.5x fewer conflicts on the hardest board and
1-1.3x on the others. No gain: target phases (much worse), rephasing, glue /
used-lately tiers for low-LBD learnts, binary-clause watches.

That lead is not inprocessing. Ablating CaDiCaL over 5 renumberings (ba1ea207 /
79afede4 median conflicts): default 227k / 370k, all inprocessing off (no elim,
subsume, vivify, probe, decompose, ternary, transred) 204k / 267k. Our learnt-clause
vivification (tested, sound) shortened ~2/3 of the clauses it tried by ~4 literals but
left the conflicts needed unchanged and cost 16-19% of the time, worse at every effort
level, so it was not kept. What remains is CaDiCaL's core search (its focused mode:
VMTF decisions, EMA restarts, reason-side bumping, clause shrinking, tiered learnts),
~2.2x / 1.7x fewer conflicts than ours on those boards.

Third round (2026-12-26): symmetry. Forbidding local swaps between answers roughly halved
the 15x15s' time where engine tuning had stalled (see `docs/number-link`). For another
type with many interchangeable answers: order the answers, forbid the swaps that go down,
and check at the end that no swap leads into the one left. `solve` also takes assumptions
(literals true for one call), to look for the likely answers first.

### 4.2 Sudoku plugin (pilot)

- `buildModel`: 81 variables, domain 1–9, constraints = 9 rows + 9 cols + 9 boxes all-different.
- `techniques` (ladder): naked single → hidden single → inequality (signed boards only)
  → joint (joint sudoku only) → arithmetic (calc sudoku only) → locked candidates
  (pointing/claiming) → naked pair → contradiction (a cell where every candidate but one
  dies by propagating naked + hidden singles; the catch-all last rung, which carries all
  127 production puzzles from empty to solved, slowest hint ~4 ms).
- The ladder is written over a unit geometry (`plugins/sudoku/units.ts`: cells, units,
  peers), not the 9x9 grid, so combo sudoku reuses it unchanged with its own geometry
  (`plugins/combo-sudoku/board.ts`), and unequal sudoku adds its signs to the 9x9
  geometry (`withSigns`; `plugins/unequal-sudoku/board.ts`), and zigzag sudoku puts its
  irregular rooms in as the box units (`plugins/zigzag-sudoku/board.ts`), and diagonal
  sudoku adds its two diagonals as `diag` units, which the ladder treats as lines
  (`plugins/diagonal-sudoku/board.ts`), and joint sudoku adds its neighbour pairs to the
  boxless geometry as `adjacent` (joined) / `apart` relations (`withJoints`;
  `plugins/joint-sudoku/board.ts`), and calc sudoku adds signs plus `sum` / `diff`
  relations carrying their number (`withArithmetic`; `plugins/calc-sudoku/board.ts`).
  Signs, joints, sums and differences are one pair-relation mechanism
  (`Relation.kind` / `k`, `relationKeep`) in candidates and propagation. Android mirrors this: `UnitHinter` holds the
  ladder, `SudokuHinter`, `ComboSudokuHinter`, `UnequalSudokuHinter`, `ZigzagSudokuHinter`,
  `DiagonalSudokuHinter`, `JointSudokuHinter` and `CalcSudokuHinter` supply the geometry.
- Difficulty = max `depth` reached by `solve`-via-techniques (backtracking is the gate, not
  the difficulty measure).

## 5. Data model changes

Add two nullable columns to `puzzle_questions` (`player/api/schema.sql`):

```sql
solution_repr     JSON        NULL,   -- computed at registration; shipped to clients
validation_status VARCHAR(16) NULL    -- 'unique' | 'multiple' | 'none' | 'unsupported' | NULL(unchecked)
```

- Nullable + additive → no migration pain; legacy rows read as `NULL` (unchecked).
- `solution_repr` shape mirrors the answer shape per type (Sudoku: `{ hints: number[][] }` fully filled).
- Ships to clients in the existing puzzle payload (extend `PUZZLE_SELECT` / `mapRecord`).

## 6. Integration points (exact)

| Concern | File / anchor | Change |
|---|---|---|
| Gate at create | `player/api/src/handlers/puzzles.ts:115` (after `validateCanon`) | If a plugin is registered for `puzzleType`: `countSolutions`. `1` → compute + store `solution_repr`, `validation_status='unique'`. `0`/`2` → **reject** create (`400`). Search budget exhausted (`unknown`) → reject with `code: "gate_unknown"`, unless the admin resubmits with `allowUnverified: true` (the "Override solver timeout" button), which skips the gate and stores `validation_status='unknown'` and no solution so the board stays in the flagged review list. Clients only offer the override after a timeout. The save then starts the backfill Lambda asynchronously for that one puzzle (`ids`, `retryUnknown`, 300 s budget; `api/src/lib/settleLater.ts`), so it settles to its real verdict and solution a few minutes later with no manual rerun. No plugin → skip (D8). |
| Gate on edit | `puzzles.ts:177` (update path, after `validateCanon`) | Same check when `canonRepr` changes; recompute `solution_repr`. |
| Solver registry | new `player/solver/` package | Mirrors `progress/index.ts` registry idiom. |
| Ship solution | `PUZZLE_SELECT` + `mapRecord` in `puzzles.ts` | Include `solution_repr`, `validation_status` in the puzzle payload. |
| Web hint UI | `player/frontend/src/renderers/sudoku.tsx` + `SudokuBoard.tsx` | "Hint" button → `nextHint(model, currentBoard)` → highlight `focusCells`, show `explanation`. Reuses existing `conflictCells` highlight machinery. |
| Android hint | `SudokuEngine.kt` (+ board UI) | Port propagation + ladder; `nextHint` on device; reveal via shipped `solution_repr`. |
| On-track check | `player/frontend/src/utils/solutionCheck.ts` + Play page; Android `PuzzleEngine.matchesSolution` (`puzzle/SolutionCheck.kt`) + play-screen chip | Opt-in toggle beside Undo/Redo, for every type with a stored solution (sudoku, combo sudoku, nurimaze, nuritwin, norinori, hitori, heyawake, nurikabe, corner chain, akari, fillomino, pencils, shikaku, slitherlink, masyu, yajilin, kuralin, hell golf, tentai show, sinkamino, skeleton puzzle, number skeleton, balance link, l-ring, perfect l-ring, omino tree, yajilix, majority yajilix, minus room, tetro chain k, balloon box, mannequin gate 2, hashi, whimsical knight, melon pie, chain block, kurodoko, sukoro, yajisan-kazusan, middle-loop, dotchi-loop, kinkonkan, icebarn, nikuzuke, heyamaru, three-way road, dumbbell, ore dango, dot plate, staring arrows 2, fake arrow, double l-ring, half-full paint, country road, ripple effect, nonogram, kakuro, LITS, zebra rope, slalom, unequal sudoku, zigzag sudoku, diagonal sudoku, joint sudoku, calc sudoku, picto link, tile paint, shakashaka, number link, choco banana, double choco, picturesque maze): "✓ On track" while every mark the player made agrees with `solution_repr` (digits equal; fills/shades/lines on, crosses/marks off), "✗ Off track" otherwise. Never says which cell; the player steps back with Undo until it turns green. Hidden when the puzzle has no stored solution; Android asks the server again on opening a cached puzzle without one, so a solution generated later shows up. A new solver type adds its case to both (a web test fails if a registered type has none). |
| Backfill | `player/api/src/lib/backfillSolver.ts`, run by the CLI `scripts/backfill-solver.ts` and by the `SolverBackfillHandler` Lambda that `deploy.yml` invokes after every deploy (`--commit --only-missing`) | Iterate registered types; write `validation_status` + `solution_repr`. A newly registered solver's existing puzzles are classified on the deploy that ships it. Puzzles stuck at `unknown` (timed out) are retried on demand by the manual **Solver rerun** workflow (`solver-rerun.yml`: optional puzzle type, per-puzzle budget), which invokes the same Lambda with `retryUnknown` and resumes it by cursor until done. The post-deploy call does **not** retry `unknown` rows. A write lands only if the row still holds the canon and verdict the run read (an edit saved during a long search keeps its own verdict). |
| Editorial review | `player/frontend/src/pages/Admin.tsx` | Filter/flag list on `validation_status IN ('multiple','none')`. |

## 7. Rollout plan (phased)

1. **Scaffold `@puzzle/solver`** — interfaces, generic drivers, empty registry, tests.
2. **Sudoku plugin** — `buildModel` + `countSolutions` + `solve`. Unit tests incl. known
   multi-solution and no-solution grids.
3. **Gate wiring** — `puzzles.ts` create/update; DB columns; feature-flag by registry.
4. **Sudoku technique ladder** (v1 rungs) + `nextHint` + tests.
5. **Web hint UI** — button, highlight, explanation.
6. **Backfill batch** — dry-run report first, then write; surface flagged puzzles in Admin.
7. **Android port** — Kotlin propagation + ladder + reveal; offline hint UI.
8. **Follow-on** — deeper Sudoku rungs; second puzzle type to validate the interface;
   revisit SAT engine only if a hard type needs it (D5).

## 8. Open questions / risks

- **Non-grid `ConstraintModel`.** The abstract interface must survive first contact with a
  non-grid type (Slitherlink edges, loop constraints). Sudoku alone won't stress it — the
  *second* type is the real interface test (step 8).
- **Backtracking scale for hard types.** Fine for Sudoku; some Nikoli types have large search
  spaces. D5 defers SAT deliberately; watch gate latency at registration.
- **Solution extractability.** Shipping `solution_repr` to clients means a determined user can
  read it. Accepted for a casual platform (D7). Anti-cheat would require API-gated reveals,
  which breaks offline — explicit either/or, not chosen now.
- **`nextHint` vs. player's pencil marks.** Decide whether hints reason purely from committed
  values or also consider the player's `notes`. Pilot: reason from committed values only.
- **Difficulty backfill.** The gate can also emit a computed difficulty; whether to overwrite
  the existing hand-set `difficulty` column or store separately is a product call (deferred).
```
