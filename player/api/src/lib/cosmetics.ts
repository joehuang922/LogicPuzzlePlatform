import { NONOGRAM } from "./sizeTag";
import type { SolvedPuzzle, XpSummary } from "./xp";
import type { FinishedCampaign } from "./campaigns";

/**
 * Cosmetics unlocked by XP: board themes, loop line styles, profile frames and
 * titles. Nothing is spent and nothing is stored: each one unlocks for good
 * once the player's overall level, a type's mastery or their solves meet its
 * requirement, worked out from the same counts as XP. Campaign cosmetics need
 * a book finished while it was the player's focus (lib/campaigns.ts
 * finishedCampaignsAt): a past completion doesn't count. Which one is in use is
 * kept on the device. The ids are the clients' keys (web
 * frontend/src/cosmetics.ts, Android ui/theme/Cosmetics.kt): keep them stable.
 */

export type CosmeticKind = "theme" | "line" | "frame" | "title";

export type Requirement =
  | { level: number }
  /** Any type's mastery level, or one type's when typeId is set. */
  | { mastery: number; typeId?: number }
  | { typesSolved: number }
  | { giantSolved: true }
  /** Focus collections finished in focus. */
  | { campaignsFinished: number }
  /** A focus collection from this publisher finished in focus; `publisher` names it. */
  | { publisherCampaign: number; publisher: string }
  /** A giant book (mostly BIG/GIANT puzzles) finished in focus. */
  | { giantCampaign: true };

export interface CosmeticDef {
  id: string;
  kind: CosmeticKind;
  name: string;
  requirement: Requirement;
}

export const COSMETICS: CosmeticDef[] = [
  { id: "classic", kind: "theme", name: "Classic", requirement: { level: 1 } },
  { id: "graphite", kind: "theme", name: "Graphite", requirement: { level: 3 } },
  { id: "midnight", kind: "theme", name: "Midnight", requirement: { level: 6 } },
  { id: "sakura", kind: "theme", name: "Sakura", requirement: { level: 9 } },
  { id: "blueprint", kind: "theme", name: "Blueprint", requirement: { level: 12 } },
  { id: "chalkboard", kind: "theme", name: "Chalkboard", requirement: { level: 16 } },
  { id: "sumi", kind: "theme", name: "Sumi & Indigo", requirement: { level: 20 } },
  { id: "mono", kind: "theme", name: "Mono Print", requirement: { mastery: 8, typeId: NONOGRAM } },
  // Publisher themes, by puzzle_publishers id (the number in each requirement).
  { id: "nagaoka", kind: "theme", name: "Nagaoka Sky", requirement: { publisherCampaign: 1, publisher: "永岡書店" } },
  { id: "gakken", kind: "theme", name: "Gakken Leaf", requirement: { publisherCampaign: 2, publisher: "学研パズル" } },
  { id: "nikoli", kind: "theme", name: "Nikoli Paper", requirement: { publisherCampaign: 3, publisher: "ニコリ" } },
  { id: "cosmic", kind: "theme", name: "Cosmic Dusk", requirement: { publisherCampaign: 4, publisher: "コスミック" } },
  { id: "library", kind: "theme", name: "Library", requirement: { campaignsFinished: 3 } },

  { id: "classic", kind: "line", name: "Classic", requirement: { level: 1 } },
  { id: "pencil", kind: "line", name: "Pencil", requirement: { level: 2 } },
  { id: "marker", kind: "line", name: "Marker", requirement: { level: 4 } },
  { id: "ink", kind: "line", name: "Ink", requirement: { level: 7 } },
  { id: "neon", kind: "line", name: "Neon", requirement: { level: 10 } },
  { id: "gold", kind: "line", name: "Gold Leaf", requirement: { mastery: 10 } },
  { id: "bookmark", kind: "line", name: "Bookmark", requirement: { campaignsFinished: 1 } },
  { id: "laurel", kind: "line", name: "Laurel", requirement: { campaignsFinished: 5 } },
  { id: "giant", kind: "line", name: "Giant", requirement: { giantCampaign: true } },

  { id: "none", kind: "frame", name: "No frame", requirement: { level: 1 } },
  { id: "bronze", kind: "frame", name: "Bronze", requirement: { level: 5 } },
  { id: "silver", kind: "frame", name: "Silver", requirement: { level: 15 } },
  { id: "gold", kind: "frame", name: "Gold", requirement: { level: 30 } },
  { id: "grid", kind: "frame", name: "Grid Master", requirement: { level: 50 } },

  { id: "none", kind: "title", name: "No title", requirement: { level: 1 } },
  { id: "novice", kind: "title", name: "Novice", requirement: { level: 2 } },
  { id: "apprentice", kind: "title", name: "Apprentice", requirement: { level: 5 } },
  { id: "solver", kind: "title", name: "Solver", requirement: { level: 10 } },
  { id: "adept", kind: "title", name: "Adept", requirement: { level: 20 } },
  { id: "expert", kind: "title", name: "Expert", requirement: { level: 30 } },
  { id: "master", kind: "title", name: "Master", requirement: { level: 50 } },
  { id: "grandmaster", kind: "title", name: "Grandmaster", requirement: { level: 75 } },
  { id: "polymath", kind: "title", name: "Polymath", requirement: { typesSolved: 20 } },
  { id: "giant-slayer", kind: "title", name: "Giant Slayer", requirement: { giantSolved: true } },
];

/** Per-type titles, for each type the player has solved: "<type> Specialist" / "<type> Master". */
export const TYPE_TITLE_LEVELS = [
  { suffix: "Specialist", mastery: 5 },
  { suffix: "Master", mastery: 10 },
];

export interface CosmeticView {
  id: string;
  kind: CosmeticKind;
  name: string;
  /** What unlocks it, e.g. "Level 12" or "Nonogram mastery 8". */
  requirement: string;
  unlocked: boolean;
}

export function describeRequirement(req: Requirement, labels: Map<number, string>): string {
  if ("level" in req) return `Level ${req.level}`;
  if ("mastery" in req) {
    return req.typeId === undefined
      ? `Any type at mastery ${req.mastery}`
      : `${labels.get(req.typeId) ?? `Type ${req.typeId}`} mastery ${req.mastery}`;
  }
  if ("typesSolved" in req) return `Solve ${req.typesSolved} puzzle types`;
  if ("campaignsFinished" in req) {
    return req.campaignsFinished === 1 ? "Finish a focus collection" : `Finish ${req.campaignsFinished} focus collections`;
  }
  if ("publisherCampaign" in req) return `Finish a ${req.publisher} focus collection`;
  if ("giantCampaign" in req) return "Finish a giant book as your focus";
  return "Solve a GIANT puzzle";
}

export function meets(
  req: Requirement,
  summary: XpSummary,
  solved: SolvedPuzzle[],
  campaigns: FinishedCampaign[] = []
): boolean {
  if ("level" in req) return summary.level >= req.level;
  if ("campaignsFinished" in req) return campaigns.length >= req.campaignsFinished;
  if ("publisherCampaign" in req) return campaigns.some((c) => c.publisherId === req.publisherCampaign);
  if ("giantCampaign" in req) return campaigns.some((c) => c.giant);
  if ("mastery" in req) {
    return summary.mastery.some((m) => (req.typeId === undefined || m.typeId === req.typeId) && m.level >= req.mastery);
  }
  if ("typesSolved" in req) return summary.mastery.length >= req.typesSolved;
  return solved.some((p) => p.size === "GIANT");
}

/** Every cosmetic with whether it's unlocked, catalog order, per-type titles last. */
export function cosmeticsFor(
  summary: XpSummary,
  solved: SolvedPuzzle[],
  labels: Map<number, string>,
  campaigns: FinishedCampaign[] = []
): CosmeticView[] {
  const defs: CosmeticDef[] = [...COSMETICS];
  for (const m of summary.mastery) {
    const label = labels.get(m.typeId) ?? `Type ${m.typeId}`;
    for (const t of TYPE_TITLE_LEVELS) {
      defs.push({
        id: `type-${m.typeId}-${t.suffix.toLowerCase()}`,
        kind: "title",
        name: `${label} ${t.suffix}`,
        requirement: { mastery: t.mastery, typeId: m.typeId },
      });
    }
  }
  return defs.map((d) => ({
    id: d.id,
    kind: d.kind,
    name: d.name,
    requirement: describeRequirement(d.requirement, labels),
    unlocked: meets(d.requirement, summary, solved, campaigns),
  }));
}
