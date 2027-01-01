import { executeStatement } from "./db";
import { DATETIME_FMT } from "./missions";
import { RelayMember } from "./relayGroups";
import { solveXp } from "./solveXp";
import { SizeTag, sizeTag } from "./sizeTag";

/**
 * Relay play (docs/relay/relay.md, Phase 4): completing a relay pays a bonus and
 * counts toward the relay achievements. Counted, never stored, like all XP.
 *
 * A relay gets its questions in batches (Q164–177 in one issue, Q178 on in the
 * next), so "complete" is measured on the chain's start: the bonus pays for the
 * longest run of its first questions the player finished before the next question
 * was added. It never shrinks when a relay is continued, and it grows to the full
 * length once the new questions are solved too. Deleted members are left out.
 */

/** The bonus: this share of the completed run's solve XP. */
export const RELAY_BONUS_SHARE = 0.5;

export interface RelayMemberState {
  puzzleId: string;
  /** When the puzzle was created ("YYYY-MM-DD HH:MM:SS"). */
  createdAt: string;
  /** Its solve XP, and when the player first finished it (null: not solved). */
  solveXp: number;
  firstFinishedAt: string | null;
}

export interface RelayRun {
  groupId: number;
  name: string | null;
  /** Questions in the completed run, and all questions now. */
  length: number;
  members: number;
  /** When its last question was first finished. */
  completedAt: string;
  xp: number;
  /** The live members, to count the run as it stood at an earlier time (runBefore). */
  states: RelayMemberState[];
}

/**
 * The completed run of a relay's live members (in chain order), or null when the
 * player hasn't finished its first question yet or stopped before the next batch
 * came. The first k questions count when they are all solved and the last of those
 * solves came before question k + 1 was created (or there is no question k + 1).
 */
export function completedRun(members: RelayMemberState[]): { length: number; completedAt: string; xp: number } | null {
  let best: { length: number; completedAt: string; xp: number } | null = null;
  let latest = "";
  let xp = 0;
  for (let k = 1; k <= members.length; k++) {
    const m = members[k - 1];
    if (!m.firstFinishedAt) break;
    if (m.firstFinishedAt > latest) latest = m.firstFinishedAt;
    xp += m.solveXp;
    const next = members[k];
    if (!next || latest < next.createdAt) best = { length: k, completedAt: latest, xp: Math.round(xp * RELAY_BONUS_SHARE) };
  }
  return best;
}

/** The run as it stood before `cut`: finishes at or after it don't count yet. */
export function runBefore(run: RelayRun, cut: string): { length: number; xp: number } | null {
  return completedRun(run.states.map((m) => (m.firstFinishedAt && m.firstFinishedAt >= cut ? { ...m, firstFinishedAt: null } : m)));
}

/**
 * Every relay's completed run for the player. Best effort: without the
 * puzzle_relay_groups table (docs/relay/relay-groups.sql) there are none.
 */
export async function loadRelayRuns(playerId: number): Promise<RelayRun[]> {
  let groups: { id: number; name: string | null; members: RelayMember[] }[];
  try {
    const result = await executeStatement("SELECT id, name, members FROM puzzle_relay_groups");
    groups = result.records.map((r) => ({
      id: Number(r.id),
      name: (r.name as string | null) ?? null,
      members: typeof r.members === "string" ? JSON.parse(r.members) : ((r.members as RelayMember[]) ?? []),
    }));
  } catch (err) {
    if (/puzzle_relay_groups' doesn't exist/i.test(err instanceof Error ? err.message : String(err))) return [];
    throw err;
  }
  const ids = [...new Set(groups.flatMap((g) => g.members.map((m) => m.puzzleId)))];
  if (ids.length === 0) return [];

  const params = ids.map((id, i) => ({ name: `p${i}`, value: { stringValue: id } }));
  const result = await executeStatement(
    `SELECT pq.id, pq.puzzle_type, pq.difficulty, pq.width, pq.height,
            JSON_LENGTH(pq.canon_repr, '$.subboards') AS subboards,
            JSON_LENGTH(pq.canon_repr, '$.hints') AS hint_rows,
            DATE_FORMAT(pq.created_at, ${DATETIME_FMT}) AS created_at,
            pq.deleted_at IS NOT NULL AS deleted,
            (SELECT DATE_FORMAT(MIN(pa.finished_at), ${DATETIME_FMT}) FROM player_attempt pa
              WHERE pa.question = pq.id AND pa.player = :player AND pa.finished_at IS NOT NULL) AS first_finished_at
     FROM puzzle_questions pq
     WHERE pq.id IN (${params.map((p) => `:${p.name}`).join(", ")})`,
    [{ name: "player", value: { longValue: playerId } }, ...params]
  );
  const byId = new Map(
    result.records.map((r) => {
      const typeId = Number(r.puzzle_type);
      const size: SizeTag | null = sizeTag({
        puzzleType: typeId,
        width: (r.width as number | null) ?? null,
        height: (r.height as number | null) ?? null,
        subboards: (r.subboards as number | null) ?? null,
        hintRows: (r.hint_rows as number | null) ?? null,
      });
      return [
        String(r.id),
        {
          deleted: r.deleted === true || Number(r.deleted) === 1,
          state: {
            puzzleId: String(r.id),
            createdAt: String(r.created_at),
            solveXp: solveXp(Number(r.difficulty), size),
            firstFinishedAt: (r.first_finished_at as string | null) ?? null,
          },
        },
      ];
    })
  );

  const runs: RelayRun[] = [];
  for (const g of groups) {
    const live = g.members.map((m) => byId.get(m.puzzleId)).filter((p) => p && !p.deleted).map((p) => p!.state);
    const run = completedRun(live);
    if (run) runs.push({ groupId: g.id, name: g.name, members: live.length, ...run, states: live });
  }
  return runs;
}
