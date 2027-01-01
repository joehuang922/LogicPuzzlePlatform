import type { RelayGroup } from "../api/client";
import type { RelayCell } from "../components/RelayCellLayer";
import { cellDigit } from "./relay";

/**
 * Relay play mode (docs/relay/relay.md, Phase 4). A puzzle is locked while a
 * puzzle that gives it a digit (the member with the matching `out` label, in the
 * same relay) is unsolved. Groups passed here hold only live members (liveGroups).
 */

/** The groups with their deleted members left out; groups left empty are dropped. */
export function liveGroups(groups: RelayGroup[], liveIds: Set<string>): RelayGroup[] {
  return groups
    .map((g) => ({ ...g, members: g.members.filter((m) => liveIds.has(m.puzzleId)) }))
    .filter((g) => g.members.length > 0);
}

export function groupsOf(puzzleId: string, groups: RelayGroup[]): RelayGroup[] {
  return groups.filter((g) => g.members.some((m) => m.puzzleId === puzzleId));
}

export interface RelayLink {
  puzzleId: string;
  labels: string[];
}

function links(puzzleId: string, groups: RelayGroup[], mine: "in" | "out"): RelayLink[] {
  const theirs = mine === "in" ? "out" : "in";
  const byPuzzle = new Map<string, Set<string>>();
  for (const g of groupsOf(puzzleId, groups)) {
    const me = g.members.find((m) => m.puzzleId === puzzleId)!;
    for (const l of me.labels) {
      if (l.role !== mine) continue;
      for (const other of g.members) {
        if (other.puzzleId === puzzleId) continue;
        if (!other.labels.some((o) => o.label === l.label && o.role === theirs)) continue;
        const set = byPuzzle.get(other.puzzleId) ?? new Set<string>();
        set.add(l.label);
        byPuzzle.set(other.puzzleId, set);
      }
    }
  }
  return [...byPuzzle.entries()].map(([id, labels]) => ({ puzzleId: id, labels: [...labels].sort() }));
}

/** The puzzles that give this one its carried digits, with the letters. */
export function giversOf(puzzleId: string, groups: RelayGroup[]): RelayLink[] {
  return links(puzzleId, groups, "in");
}

/** The puzzles this one passes digits to, with the letters. */
export function takersOf(puzzleId: string, groups: RelayGroup[]): RelayLink[] {
  return links(puzzleId, groups, "out");
}

/** What has to be solved first; empty when the puzzle is playable. */
export function lockOf(puzzleId: string, groups: RelayGroup[], solved: Set<string>): RelayLink[] {
  return giversOf(puzzleId, groups).filter((g) => !solved.has(g.puzzleId));
}

export type MemberState = "solved" | "started" | "playable" | "locked";

export function memberState(puzzleId: string, groups: RelayGroup[], solved: Set<string>, attempted: Set<string>): MemberState {
  if (solved.has(puzzleId)) return "solved";
  if (lockOf(puzzleId, groups, solved).length > 0) return "locked";
  return attempted.has(puzzleId) ? "started" : "playable";
}

/** The relay marks to draw on this puzzle's board; an "in" cell carries its given. */
export function relayCellsOf(
  puzzleId: string,
  groups: RelayGroup[],
  puzzleType: number,
  canon: unknown
): RelayCell[] {
  const seen = new Map<string, RelayCell>();
  for (const g of groupsOf(puzzleId, groups)) {
    for (const l of g.members.find((m) => m.puzzleId === puzzleId)!.labels) {
      const key = `${l.r},${l.c}`;
      if (seen.has(key)) continue;
      const digit = l.role === "in" ? cellDigit(puzzleType, canon, l.r, l.c) : undefined;
      seen.set(key, { r: l.r, c: l.c, label: l.label, role: l.role, digit: digit && digit > 0 ? digit : undefined });
    }
  }
  return [...seen.values()];
}

export function isComplete(group: RelayGroup, solved: Set<string>): boolean {
  return group.members.length > 0 && group.members.every((m) => solved.has(m.puzzleId));
}

/** The relays that solving `puzzleId` just completed. */
export function completedBy(puzzleId: string, groups: RelayGroup[], solvedBefore: Set<string>): RelayGroup[] {
  const after = new Set(solvedBefore).add(puzzleId);
  return groupsOf(puzzleId, groups).filter((g) => !isComplete(g, solvedBefore) && isComplete(g, after));
}

/** The relays each puzzle belongs to, first relay first; puzzles in none are absent. */
export function relayIndex(groups: RelayGroup[]): Map<string, RelayGroup[]> {
  const index = new Map<string, RelayGroup[]>();
  for (const g of groups) for (const m of g.members) index.set(m.puzzleId, [...(index.get(m.puzzleId) ?? []), g]);
  return index;
}

/** A display name for a relay: its name, else the first and last member titles. */
export function relayName(group: RelayGroup, titles: Map<string, string | null>): string {
  if (group.name) return group.name;
  const first = titles.get(group.members[0]?.puzzleId) ?? "?";
  const last = titles.get(group.members[group.members.length - 1]?.puzzleId) ?? "?";
  return group.members.length > 1 ? `Relay ${first} – ${last}` : `Relay ${first}`;
}

/** The unlock message: "Solve Q164 first: it gives A." */
export function lockMessage(lock: RelayLink[], titles: Map<string, string | null>): string {
  const parts = lock.map((l) => `${titles.get(l.puzzleId) || "the previous question"} (it gives ${l.labels.join(", ")})`);
  return `Solve ${parts.join(" and ")} first.`;
}
