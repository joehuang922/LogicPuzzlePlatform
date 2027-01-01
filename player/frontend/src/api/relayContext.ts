import { Puzzle, RelayGroup, getSolvedQuestions, listPuzzles, listRelayGroups } from "./client";
import { liveGroups } from "../utils/relayPlay";

/**
 * What relay play needs for a collection (docs/relay/relay.md, Phase 4): its relays
 * (live members only), its puzzles (titles, types, givens), and what the player has
 * solved and started among the relay members. Null when the collection has no relay,
 * or relays can't be read: everything then plays unlocked, as before relays.
 */
export interface RelayPlayContext {
  groups: RelayGroup[];
  puzzles: Map<string, Puzzle>;
  solved: Set<string>;
  attempted: Set<string>;
}

// Relays and puzzles change rarely; keep them a few minutes. Progress is read fresh.
const TTL_MS = 5 * 60 * 1000;
const cache = new Map<number, { at: number; data: Promise<{ groups: RelayGroup[]; puzzles: Map<string, Puzzle> } | null> }>();

async function loadStatic(srcCollection: number) {
  let groups: RelayGroup[];
  try {
    groups = (await listRelayGroups(srcCollection)).groups;
  } catch {
    return null;
  }
  if (groups.length === 0) return null;
  const puzzles = new Map((await listPuzzles({ srcCollection })).puzzles.map((p) => [p.id, p]));
  const live = liveGroups(groups, new Set(puzzles.keys()));
  return live.length > 0 ? { groups: live, puzzles } : null;
}

export async function loadRelayContext(srcCollection: number | null | undefined, player: number): Promise<RelayPlayContext | null> {
  if (!srcCollection) return null;
  let entry = cache.get(srcCollection);
  if (!entry || Date.now() - entry.at > TTL_MS) {
    entry = { at: Date.now(), data: loadStatic(srcCollection) };
    cache.set(srcCollection, entry);
  }
  const data = await entry.data;
  if (!data) return null;
  const ids = [...new Set(data.groups.flatMap((g) => g.members.map((m) => m.puzzleId)))];
  const progress = await getSolvedQuestions(player, ids);
  return {
    ...data,
    solved: new Set(progress.solvedQuestions),
    attempted: new Set(progress.attemptedQuestions ?? []),
  };
}
