# Collection campaigns — design

Status: **v1 scoped, not started** (2026-12-17). Nothing here is built yet.
The [near-term plan (v1)](#near-term-plan-v1-focus-collection) is what we
build first; everything after it is the later, effort-in-minutes design (v2),
kept for reference.

## Problem

XP, missions, achievements and cosmetics reward solving in general, but nothing
pulls a player through a *whole* collection. The only collection rewards are the
`collection_complete_1` / `_3` achievements (`lib/achievements.ts`), which pay
the same for a 10-puzzle set as for a 400-puzzle book. Big collections fail at
two points:

- **The start**: "0 / 312" is too far away to feel like a goal.
- **The end**: the last ~10% are the puzzles the player skipped — the hardest,
  the most tedious, or ones they gave up on. Progress stalls at 280 / 312.

## Goals

- A player can commit to one collection and get a steady, personal plan to
  finish it, at a pace that fits their life.
- Large goals break into near goals (chapters, milestones) so there's always
  something close to finish.
- The endgame gets explicit help, not just a longer list.
- Rewards scale with the effort a collection really takes.

Non-goals: competitive or social features (too few players per collection for
now); mastery or replay tiers (later, see Phase 5).

## Collection shapes

The design has to handle three real shapes without per-collection special cases:

| Shape | Example | Make-up |
|---|---|---|
| Mixed | ニコリぺんぱ | ~9 types × 20–30 puzzles |
| Skewed | ナンプレランド | 300+, ~80% sudoku, ~20% sudoku variants |
| Giant | ニコリ・ザ・ジャイアント, 難問ロジック | few puzzles, each 1–2h+ |

Player pace also varies widely: 2–3 to 10–15 puzzles a day, depending on
lifestyle and difficulty. So pace can't be a fixed puzzle count.

## Near-term plan (v1): focus collection

Decided 2026-12-17. v1 avoids the effort-in-minutes model, which waits on
measuring solve-time data, and builds on what already exists: missions, the
collection manifest and solved set, `solveXp`, and stateless cosmetics.

### Decisions

- **Only sealed collections** can be a focus (campaign) target.
- **Completion** = every live puzzle (`deleted_at IS NULL`) solved. A sealed
  collection shouldn't hold no-solution or multi-solution puzzles, so the
  admin **seal action refuses while any puzzle has `validation_status`
  `none` or `multiple`**. (NULL — no autosolver for the type — is fine.) The
  existing `completedCollections` query in `lib/achievements.ts` is aligned:
  it skips deleted puzzles and **counts only sealed collections**. Unlocked
  achievements are stored in `player_achievement` (insert-only), so players
  keep any `collection_complete_*` they already have; only future unlocks use
  the stricter rule.
- **No chapters in v1.** Splitting needs judgment in most collections. Quarter
  milestones and the "N to go" list do the near-goal job everywhere. Chapters
  may come back later, only for homogeneous collections (one type, one book,
  numbered), as plain consecutive blocks.
- **No per-collection frames or titles.** They were judged dull.

### 1. Focus collection adds missions

- The player picks **one** sealed collection as their focus. Switching
  pauses the previous one (its row stays) and resumes it later where it was.
- The focus **adds** missions to the normal set (`lib/missions.ts`); it never
  replaces one. (Changed 2026-12-23: v1 first filled the normal slots from the
  book, which left a player with nothing but collection missions.)
  - day: two `solve_type` missions of the book's types (types with only
    BIG/GIANT puzzles left are never drawn, in the normal set either);
  - week: `solve_count` of 5 from the book, and one of its BIG puzzles;
  - month: one of its GIANT puzzles;
  - they carry a `collectionId` param (only solves from the collection count),
    are labelled "from <collection>", and sit in slots ≥ 10 (`FOCUS_SLOT`);
  - they pay mission XP, but the period's set bonus needs the normal set only.
- **Giant books** (≥ half of the live puzzles carry a BIG/GIANT size tag), and
  any book once only BIG/GIANT puzzles are left to solve:
  - **one extra weekly mission** from the book (an assigned puzzle), nothing
    more;
  - the normal draw leaves the book's puzzles out, so it isn't asked for twice;
  - **carry-over**: an assigned focus puzzle with an unfinished attempt is
    kept in next week's slot instead of redrawn. This is the key rule: a
    3-hour puzzle over two weekends isn't a failure.
  - One a week takes a 25–30 puzzle book about 6–7 months: "finish before next
    year's issue".
- Missions are a floor, not a ceiling: any solve from the book counts toward
  its progress.

### 2. Book progress, milestones and the last mile

- Focus header (collection page + missions panel): "12 / 28 · started Sep 3"
  and a simple projected finish from the solve rate since the focus started
  ("at this pace: June").
- **Quarter milestones** 25 / 50 / 75 / 100%, with XP scaled to the book: a
  share of the sum of `solveXp(difficulty, size)` over the collection's live
  puzzles. That sum already weights difficulty and BIG ×3 / GIANT ×6, so a
  giant book pays fairly without the minutes model. Computed in `summarizeXp`
  from the campaign row and solves; nothing extra stored.
- **"N to go"**: at ≥ 90% (or ≤ 10 left) the collection page lists the
  remaining puzzles, each flagged "attempted before" with its best progress.

### 3. Campaign cosmetics

- **Bookshelf** on the profile: the cover of every sealed collection, grey until
  completed, the focus book shown in progress. **Past completions count**: a
  sealed collection finished before v1 shows in colour.
- **Publisher themes**: a board theme for finishing a focus campaign from that
  publisher's collections (e.g. a Nikoli paper and ink look). Hand-tuned, one
  per publisher, following the role-based theme rules (Board rendering in
  CLAUDE.md).
- **Campaign-count unlocks**: exclusive themes or line styles for 1 / 3 / 5
  completed focus campaigns, and a "Giant" line style for finishing a giant
  book.
- Publisher themes and campaign-count unlocks need the book **finished while
  in focus** (focus-only; no credit for past completions). New
  `lib/cosmetics.ts` requirement kinds, e.g. `{ campaignsCompleted: n }`,
  `{ publisherCampaign: publisherId }`, `{ giantCampaign: true }`, worked out
  from `player_campaign` rows.

### Data (v1)

A minimal `player_campaign` (subset of the v2 table below): `player`,
`collection`, `status` (active | paused | completed | abandoned),
`started_at`, `completed_at`, `solved_at_start`; unique `(player,
collection)`. The focus is the player's `active` row. Schema change goes
through `player/api/db.sh` before the push, with the user's OK.

### Build order

1. ✅ Seal guard (`validation_status` none/multiple/unknown), completion
   definition, aligned achievement query.
2. `player_campaign`, focus picker (web + Android), mission steering with the
   giant-book rules and carry-over. ✅ API (`lib/campaigns.ts`, `GET/PUT
   /profile/focus`, focus-aware `lib/missions.ts`) and web (Home focus bar,
   Profile focus line). ✅ Android (Home focus pill, focus bar with switch
   confirm and milestone stamps; Profile focus card). A new focus steers
   missions from the next day / week / month; missions already drawn stay.
3. Focus header, quarter milestones and XP, "N to go". ✅ API + web.
   Milestones pay 5% / 5% / 5% / 15% of the book's total solve XP at 25 / 50
   / 75 / 100%; only those above `solved_at_start` pay (paused campaigns
   still pay). Projected finish = pace since the focus started, shown after
   2 solves and 3 days. "N to go" shows on any open collection with ≤ 10
   left or ≥ 90% solved, puzzles tried before first. ✅ Android too.
4. ✅ Bookshelf, publisher themes, campaign-count unlocks (API, web,
   Android). Bookshelf: `bookshelf` on GET /profile, every sealed
   collection, grey until finished, ★ when finished as the focus. Cosmetics
   (lib/cosmetics.ts, from `finishedCampaignsAt`: every live puzzle solved
   while the campaign isn't paused): themes `nagaoka` / `gakken` / `nikoli`
   / `cosmic` by publisher id 1-4, `library` (dark) for 3 finished; lines
   `bookmark` (1), `laurel` (5), `giant` (a giant book). `setFocus` settles
   a finished focus before pausing it, so switching away keeps the credit.
   A new publisher needs its own theme added by hand.

## Later (v2): effort-in-minutes campaign

Everything below is the fuller design: pace picker, effort estimates,
daily-minutes missions, streak, messages, rescue tokens. Where it conflicts
with v1's decisions (chapters, per-collection badges/titles), v1 wins.

## Core idea: measure effort in minutes, not puzzles

Every count in the campaign — pace, chapter size, mission targets, milestone
XP — is in **estimated solving minutes**. Then a skewed sudoku book, a mixed
Penpa book and a giant book all go through the same rules, and a player's pace
comes from their own history.

### Effort estimate

`estMinutes(player, puzzle)`:

1. **Global baseline**: median of the final `elapsed_seconds` of finished
   attempts (last snapshot with `finished = TRUE` in `player_attempt_snapshot`),
   grouped by `(puzzle_type, difficulty, sizeTag)`. Only first solves; drop
   outliers (> p95, which are mostly "left the app open"). Use it only when the
   bucket has ≥ N solves (N ≈ 10). Otherwise fall back to
   `(puzzle_type, difficulty)`, then `(difficulty, sizeTag)`, then a static
   table seeded by hand, scaled like `SIZE_MULTIPLIER` (BIG ×3, GIANT ×6).
2. **Personal factor**: the player's median ratio of actual to baseline on
   that type over their last ~30 solves of it, clamped to [0.4, 2.5]. Players
   with too little history get 1.0.

The baselines are cheap to recompute nightly or on demand and cache: a small
table `puzzle_effort_baseline (puzzle_type, difficulty, size_tag, median_s,
n)`. The personal factor is computed per request from the player's recent
solves.

**First step before anything else**: measure how much `elapsed_seconds` data
there is per bucket. That decides N and how much the static table matters.

### Pace

On campaign start, compute the player's **usual daily minutes**: total
`elapsed_seconds` of solves in their last 28 days ÷ active days (with a floor
for new players). Offer:

- **Relaxed** ≈ 0.5× usual, **Steady** ≈ 1×, **Sprint** ≈ 1.5×; or
- **Pick a finish date** → show the daily minutes it needs, with a warning
  above ~1.5× usual ("that's 2× your usual play").

The campaign stores the chosen `daily_minutes`. The **projected finish date**
is `remaining estMinutes ÷ daily_minutes`, recomputed on every read, so it
moves with how fast they actually solve. That alone feeds messages like
"you're 20% ahead of estimate; finish moved up to Feb 20".

## Campaign lifecycle

- **Eligibility**: sealed collections only (`puzzle_collections.sealed`). An
  unsealed collection can grow, so the finish line could move.
- **One active campaign per player** (maybe two later). Starting a new one
  pauses the current one; it doesn't delete it.
- **Earlier solves count.** The campaign starts at the player's current
  progress. Separately it records "solved during campaign" for the
  certificate.
- **Completion** = every *eligible* puzzle in the collection solved. Eligible =
  live (`deleted_at IS NULL`) and not under editorial concern (the same rule
  as missions: `validation_status` none / multiple / unverified). Otherwise a
  broken puzzle blocks completion forever. ⚠ The existing
  `completedCollections` query counts all puzzles, deleted ones included.
  Align the two (see Open questions).
- States: `active → paused ↔ active → completed`, or `abandoned`.

## Chapters

Chapters are derived, not stored. They're a pure function of the
collection's puzzles, so they're recomputed on read and stable as long as the
sealed collection doesn't change.

Target chapter size: **~2–3 hours of baseline effort** (global medians, not
personal, so chapters look the same for everyone).

Shape rule, from the collection's type mix:

- **Mixed** (≥ 3 types each ≥ 10% of puzzles): one chapter per type
  ("Masyu"). A type over ~2 chapter-sizes is split into "Masyu I / II".
- **Skewed** (one type ≥ 70%): chapters by source order (or difficulty band if
  there's no usable order), each ~2–3h. Minority types are **spread through**
  the chapters, not given their own chapter, so each sudoku chapter carries a
  few variants.
- **Giant** (median baseline per puzzle ≥ 60 min): every puzzle is its own
  chapter. Chapter rewards then land per solve, which is what a 2h puzzle
  deserves.
- Anything else: fall back to the skewed rule.

Each finished chapter gives a stamp in the collection view plus small XP (see
Rewards).

## Recommendations: what to play next

The campaign keeps an ordered "next up" queue built from the eligible unsolved
puzzles:

1. **Unfinished attempts first**: puzzles with an unfinished `player_attempt`,
   most progress first ("finish what you started").
2. **Current chapter** before later chapters.
3. **Difficulty ramp**: inside the plan, easier first; the hardest ~15% are
   kept for the second half of the campaign, not the very end.
4. **Type rotation**: no type twice in a row when there's a choice. In a skewed
   collection, a minority type about every 4th–5th pick, as a change of pace,
   so variants don't pile up at the end.
5. **Big puzzles spread out**: at most one BIG/GIANT per week in a non-giant
   collection.

## Mission integration

The campaign is **a row in the existing missions panel**, not a separate
system. It reuses `player_mission` with a new `kind` and the existing rules:
progress counted from attempts in the window, one refresh per period.

### Cadence is derived from effort

- Median baseline per puzzle **< 60 min** → **daily** campaign missions.
- Otherwise (giant shape) → **weekly** missions (one assigned puzzle per week,
  or per two weeks when the puzzle's estimate is over the weekly budget), plus a
  **monthly** "finish N" goal.
- Admin override on the collection (`campaign_cadence` NULL = derived) for edge
  cases.

### Mission kinds

- `campaign_assigned`: solve these specific puzzles (like `solve_assigned`, but
  drawn from the queue above). Daily: picks whose estMinutes sum to about
  `daily_minutes`, so one player gets 3 Hard puzzles and another 8 Easy ones.
  The UI shows "≈ 45 min".
- `campaign_session` (giant shape only): spend ≥ M minutes on the current
  assigned puzzle today. Measured from `player_attempt_snapshot`: the
  `elapsed_seconds` delta between the last snapshot before the window and the
  last one inside it. That works only if clients send snapshots mid-solve, not
  only at finish. **Check this per client (web, Android) before relying on
  it.** If they don't, giant campaigns run on weekly missions alone.

Slots: campaign missions use their own slot range (e.g. slot ≥ 10) in the same
`(player, period, period_start, slot)` key so they never collide with
regular missions. The periodic set bonus (`SET_BONUS_XP`) ignores campaign
slots.

## Streak

- **Weekly, not daily**: a week counts when the player met ≥ ~70% of the week's
  campaign minutes (or, in giant shape, made progress on the assigned puzzle).
- **Freezes**: going ≥ 150% over a week's target earns a freeze (hold max 2).
  A missed week spends one automatically.
- Computed from attempts and snapshots on read, like mission progress. Only
  the freeze balance needs storing.

## Encouraging messages

Generated from the player's data, never generic. Each is a rule with a trigger
and a template. They're shown on campaign surfaces (collection page, missions
row, solve-complete sheet), at most one per solve, no push notifications in
v1. Candidates:

- Milestones: 10 / 25 / 50 / 75 / 90% and each chapter ("Halfway: 156 / 312").
- Pace: "9 days ahead of plan", "finish moved up to Feb 20".
- Type completion: "You've solved every Nurikabe in this book."
- Speed-up: the median time on a type in the last 10 campaign solves vs the
  first 10 ("Hard Heyawake: 14m → 8m").
- Firsts: longest solve, hardest solve, first GIANT in this collection.
- Rematch: "4 of the puzzles left are ones you gave up on before."
- Giant shape: "2h into #7, 60% filled", and "This is your longest solve yet."

Messages are shared logic: computed on the API and returned as `{ id, text
params }` so web and Android render the same set.

## Last mile

When ≥ 90% of eligible puzzles are solved (or ≤ 10 are left):

- The collection page switches to a **"N to go"** view: the remaining puzzles,
  each with its attempt count and best progress.
- **Last-mile XP multiplier** (×1.5) on the solves that finish the collection.
- **Rescue tokens**: 1–2 per campaign, earned at 50% / 90%. Each reveals one
  correct cell on one puzzle (only for types with `solution_repr`). This
  keeps one stuck puzzle from blocking a 300-puzzle finish.

## Progress visuals

- **Cover mosaic**: `cover_src` divided into one tile per eligible puzzle,
  shown greyscale or hidden and revealed in colour as each is solved. Tiles are
  laid out in chapter order, so each chapter fills a region. Giant collections
  get few, large tiles. Collections without a cover fall back to a stamp
  grid.
- **Chapter stamps**: one per chapter, on the collection page.
- Both are client-only rendering from the manifest plus the solved set the
  clients already have.

## Rewards

Effort-scaled, so a 25-puzzle giant book pays about as much as a 300-puzzle
sudoku book:

- **Milestone XP** at 25 / 50 / 75 / 100%: `k × total baseline hours` of the
  collection, e.g. 10 XP per baseline hour at each quarter and 40 per hour at
  completion. Tune against `MISSION_XP` / `SOLVE_XP` so finishing a big book is
  worth roughly a month of missions.
- **Chapter XP**: small, `≈ 5 × chapter baseline hours`.
- **Campaign cosmetics**: see v1 (bookshelf, publisher themes,
  campaign-count unlocks). Per-collection badges, frames and titles were
  dropped as dull.
- **Completion certificate**: a shareable card with days taken, total time,
  puzzles, fastest solve, hardest solve and longest streak.
- **Achievements**: keep `collection_complete_*`, add effort-tier ones
  ("Complete a collection of 50+ baseline hours").

## Data model

New:

```sql
CREATE TABLE player_campaign (
  id            INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  player        INT NOT NULL,
  collection    INT NOT NULL,
  status        VARCHAR(12) NOT NULL,      -- active | paused | completed | abandoned
  daily_minutes INT NOT NULL,              -- chosen pace
  target_date   DATE NULL,                 -- when the player picked a finish date
  started_at    DATETIME NOT NULL,
  completed_at  DATETIME NULL,
  freezes       TINYINT NOT NULL DEFAULT 0,
  rescue_tokens TINYINT NOT NULL DEFAULT 0,
  solved_at_start INT NOT NULL,            -- for "solved during campaign"
  FOREIGN KEY (player) REFERENCES player_account(id),
  FOREIGN KEY (collection) REFERENCES puzzle_collections(id),
  UNIQUE KEY uq_campaign (player, collection)
);

CREATE TABLE puzzle_effort_baseline (
  puzzle_type INT NOT NULL,
  difficulty  INT NOT NULL,
  size_tag    VARCHAR(8) NOT NULL,         -- '' | BIG | GIANT
  median_s    INT NOT NULL,
  n           INT NOT NULL,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (puzzle_type, difficulty, size_tag)
);
```

Optional: `puzzle_collections.campaign_cadence VARCHAR(8) NULL`.

Everything else (progress, chapters, streak weeks, messages, milestones
reached) is computed on read, in line with missions and cosmetics. Milestone
XP is computed like mission XP in `summarizeXp`, from the campaign row and
solves, so nothing is stored twice.

Schema changes go through `player/api/db.sh` before the push.

## API

- `GET /collections/{id}/campaign-preview`: shape, chapters, total baseline
  hours, the player's usual daily minutes, and the pace options with projected
  dates.
- `POST /profile/campaigns`: `{ collection, dailyMinutes | targetDate }`.
- `PATCH /profile/campaigns/{id}`: change pace, pause, resume, abandon.
- `GET /profile/campaigns/active`: progress, chapters with their state,
  projected date, streak, next-up queue (first ~10), messages, last-mile
  state, tokens.
- `POST /profile/campaigns/{id}/rescue`: spend a token → `{ question, cell,
  value }`.
- `GET /profile/missions` gains the campaign row (generated with the other
  periods).

## Clients

Web and Android together, as with every player feature:

- Collection page: a "Start campaign" button (sealed collections only), the
  pace picker sheet, then the campaign header (mosaic, % done, projected date,
  streak, next up).
- Missions panel: the campaign row.
- Solve-complete sheet: the campaign message, chapter or milestone
  celebration.
- Profile: the active campaign card; finished campaigns with certificates.

## Phases

1. **Measure.** Baseline-time coverage per bucket; check mid-solve snapshot
   sync on web and Android; check whether puzzle titles give a usable source
   order. No user-visible change.
2. **Visuals for everyone.** Chapters, chapter stamps and the cover mosaic on
   every collection page (no opt-in), plus an aligned completion definition.
3. **Campaign core.** `player_campaign`, effort estimate, pace picker,
   projected date, next-up queue, campaign mission row (daily + weekly
   cadence), weekly streak.
4. **Motivation layer.** Messages, last mile, rescue tokens, milestone and
   chapter XP, per-collection badge and title, certificate.
5. **Later.** `campaign_session` for giant books (if snapshots allow), mastery
   tiers, curated collection themes, "you're ahead of X% of players".

## Open questions

- **Source order**: there's no order column on `puzzle_questions`. Is the
  number in `title` reliable enough for "book order", or should we add a
  `src_index`?
- ~~Completion definition~~: decided in v1 (live puzzles, sealed only, seal
  guard; achievements aligned, existing unlocks kept).
- ~~Concurrent campaigns~~: one focus at a time in v1.
- **Rescue tokens**: acceptable for puzzle purists, or certificate-visible
  ("completed with 1 rescue")?
- **Baseline bias**: solve times come mostly from the most active players.
  Does the personal factor correct enough of that?
