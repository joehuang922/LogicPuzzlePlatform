import { FLAGGED_STATUSES } from "./missions";

/**
 * Sealing a collection fixes what "complete" means for it (collection
 * achievements, campaigns: docs/collection-campaigns.md), so every live puzzle
 * in it must be solvable. A puzzle whose autosolver found no solution, several,
 * or timed out (FLAGGED_STATUSES) blocks the seal until it's fixed, deleted or
 * re-verified. NULL (no autosolver for the type) doesn't block.
 */

export const SEAL_BLOCKING_STATUSES = FLAGGED_STATUSES;

export interface SealBlocker {
  id: string;
  title: string | null;
  validationStatus: string;
}

const STATUS_LABEL: Record<string, string> = {
  none: "no solution",
  multiple: "several solutions",
  unknown: "solver timed out",
};

const LISTED = 5;

/** The 400 message for a refused seal, or null when nothing blocks it. */
export function sealBlockedMessage(blockers: SealBlocker[]): string | null {
  if (blockers.length === 0) return null;
  const shown = blockers
    .slice(0, LISTED)
    .map((b) => `${b.title?.trim() || b.id} (${STATUS_LABEL[b.validationStatus] ?? b.validationStatus})`);
  const more = blockers.length > LISTED ? `, and ${blockers.length - LISTED} more` : "";
  const n = blockers.length;
  return (
    `Can't seal: ${n} puzzle${n === 1 ? "" : "s"} in this collection ` +
    `${n === 1 ? "needs" : "need"} review first: ${shown.join(", ")}${more}. ` +
    "Fix, delete or re-run the solver on them, then seal."
  );
}
