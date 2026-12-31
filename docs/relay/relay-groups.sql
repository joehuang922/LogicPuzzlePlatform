-- Question relay groups (docs/relay/relay.md, Phase 2). Run once, before the API
-- that uses it is deployed:  player/api/db.sh --file docs/relay/relay-groups.sql
CREATE TABLE IF NOT EXISTS puzzle_relay_groups (
  id             INT          NOT NULL AUTO_INCREMENT PRIMARY KEY,
  src_collection INT          NOT NULL,
  name           VARCHAR(255) NULL,
  -- In chain order: [{ "puzzleId": "...", "labels": [{ "label": "A", "r": 8, "c": 0, "role": "in" }] }]
  members        JSON         NOT NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (src_collection) REFERENCES puzzle_collections(id)
);
