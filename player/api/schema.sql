-- difficulty enum:
--   1 = very-easy
--   2 = easy
--   3 = normal
--   4 = hard
--   5 = super-hard

CREATE TABLE IF NOT EXISTS puzzle_types (
  id           INT          NOT NULL PRIMARY KEY,
  name         VARCHAR(128) NOT NULL,
  jp_label     VARCHAR(128) NOT NULL,
  rule         TEXT         NOT NULL,
  -- Experimental, reader-invented types from a single magazine appearance (few
  -- puzzles, not published periodically). Listed after every other type.
  incubating   TINYINT(1)   NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS puzzle_publishers (
  id               INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name             VARCHAR(255) NOT NULL UNIQUE,
  -- How many difficulty levels the publisher prints (5 for ★★☆☆☆, 10 for
  -- "Lv.7/10"); the parser assumes it when a page shows a level but no maximum.
  difficulty_scale INT          NULL
);

CREATE TABLE IF NOT EXISTS puzzle_collections (
  id           INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(255) NOT NULL,
  publisher_id INT          NULL,
  publish_at   DATE         NULL,
  cover_src    VARCHAR(512) NULL,
  -- Closed to new puzzles (no create or move into it); set by the admin edit only.
  sealed       BOOLEAN      NOT NULL DEFAULT FALSE,
  -- The collection's own difficulty scale size; NULL inherits its publisher's.
  difficulty_scale INT      NULL,
  FOREIGN KEY (publisher_id) REFERENCES puzzle_publishers(id)
);

-- Question relay groups (docs/relay): consecutive questions linked by label cells.
-- members (JSON, chain order): [{ "puzzleId", "labels": [{ "label", "r", "c", "role": "in" | "out" }] }].
CREATE TABLE IF NOT EXISTS puzzle_relay_groups (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  src_collection INT          NOT NULL,
  name           VARCHAR(255) NULL,
  members        JSON         NOT NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (src_collection) REFERENCES puzzle_collections(id)
);

CREATE TABLE IF NOT EXISTS player_account (
  id           INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(255) NOT NULL,
  password     VARCHAR(255) NOT NULL,
  role         VARCHAR(64)  NOT NULL
);

CREATE TABLE IF NOT EXISTS puzzle_questions (
  id              VARCHAR(36)  NOT NULL PRIMARY KEY,
  puzzle_type     INT          NOT NULL,
  title           VARCHAR(255) NULL,
  author          VARCHAR(255) NULL,
  difficulty      INT          NOT NULL,
  width           INT          NULL,
  height          INT          NULL,
  canon_repr      JSON         NOT NULL,
  src_collection  INT          NULL,
  special         BOOLEAN      NOT NULL DEFAULT FALSE,
  -- Auto-solve gate (docs/auto-solve): computed at registration for supported types.
  -- solution_repr holds the unique solution (canonical shape); validation_status is
  -- 'unique' | 'multiple' | 'none' | NULL (unchecked / unsupported type).
  solution_repr     JSON         NULL,
  validation_status VARCHAR(16)  NULL,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  -- Soft delete: rows are never hard-deleted so an offline attempt (with an FK
  -- to this table) can always sync. NULL = live; a timestamp = deleted/hidden.
  deleted_at      TIMESTAMP    NULL,
  FOREIGN KEY (puzzle_type) REFERENCES puzzle_types(id),
  FOREIGN KEY (src_collection) REFERENCES puzzle_collections(id)
);

CREATE TABLE IF NOT EXISTS player_attempt (
  id           VARCHAR(36)  NOT NULL PRIMARY KEY,
  player       INT          NOT NULL,
  question     VARCHAR(36)  NOT NULL,
  created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at  TIMESTAMP    NULL,
  -- Server time of the last insert/update; the GET /sync pull cursor. Not
  -- created_at, which POST /sync copies from the client.
  changed_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_attempt_player_changed (player, changed_at),
  FOREIGN KEY (player) REFERENCES player_account(id),
  FOREIGN KEY (question) REFERENCES puzzle_questions(id)
);

CREATE TABLE IF NOT EXISTS player_attempt_snapshot (
  id              VARCHAR(36)  NOT NULL PRIMARY KEY,
  attempt         VARCHAR(36)  NOT NULL,
  current_answer  JSON         NOT NULL,
  progress        FLOAT        NOT NULL DEFAULT 0.0,
  elapsed_seconds INT          NOT NULL DEFAULT 0,
  finished        BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- Server receive time; the GET /sync pull cursor (created_at may be the client's).
  received_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_snapshot_received (received_at, id),
  FOREIGN KEY (attempt) REFERENCES player_attempt(id)
);

CREATE TABLE IF NOT EXISTS player_achievement (
  id              INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  player          INT          NOT NULL,
  achievement_id  VARCHAR(64)  NOT NULL,
  unlocked_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player) REFERENCES player_account(id),
  UNIQUE KEY uq_player_achievement (player, achievement_id)
);

-- Periodic missions: a fixed set per player per day / week (Monday start) /
-- month, in the player's time zone, generated on first request (see
-- lib/missions.ts); slot orders the missions within a period. period_start is
-- the local date the period starts on; window_start/end are that period's
-- bounds in UTC, frozen at generation. Progress is counted from
-- player_attempt.finished_at inside the window; completed_at is the finish
-- time of the solve that reached the target.
CREATE TABLE IF NOT EXISTS player_mission (
  id            INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  player        INT          NOT NULL,
  period        VARCHAR(8)   NOT NULL,
  period_start  DATE         NOT NULL,
  slot          TINYINT      NOT NULL,
  window_start  DATETIME     NOT NULL,
  window_end    DATETIME     NOT NULL,
  kind          VARCHAR(32)  NOT NULL,
  params        JSON         NOT NULL,
  target        INT          NOT NULL,
  completed_at  DATETIME     NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (player) REFERENCES player_account(id),
  UNIQUE KEY uq_player_mission_slot (player, period, period_start, slot)
);

-- Focus collections (lib/campaigns.ts, docs/collection-campaigns.md): one row
-- per collection a player has made their focus. status: active (the focus, at
-- most one per player), paused (focus moved elsewhere), completed (every live
-- puzzle solved while in focus). solved_at_start: live puzzles already solved
-- when it started. Progress itself is counted from player_attempt.
CREATE TABLE IF NOT EXISTS player_campaign (
  id              INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  player          INT          NOT NULL,
  collection      INT          NOT NULL,
  status          VARCHAR(12)  NOT NULL,
  started_at      DATETIME     NOT NULL,
  completed_at    DATETIME     NULL,
  solved_at_start INT          NOT NULL DEFAULT 0,
  FOREIGN KEY (player) REFERENCES player_account(id),
  FOREIGN KEY (collection) REFERENCES puzzle_collections(id),
  UNIQUE KEY uq_player_campaign (player, collection),
  INDEX idx_player_campaign_status (player, status)
);
