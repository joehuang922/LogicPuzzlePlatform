import { SizeTag } from "./sizeTag";

/**
 * Solve XP by difficulty, times the size pill. Its own module so focus
 * campaigns (lib/campaigns.ts) can weigh a book without importing lib/xp.ts,
 * which imports them. lib/xp.ts re-exports these.
 */
export const SOLVE_XP: Record<number, number> = { 1: 10, 2: 15, 3: 25, 4: 40, 5: 60 };
export const SIZE_MULTIPLIER: Record<SizeTag, number> = { BIG: 3, GIANT: 6 };

export function solveXp(difficulty: number, size: SizeTag | null): number {
  const base = SOLVE_XP[difficulty] ?? SOLVE_XP[3];
  return base * (size ? SIZE_MULTIPLIER[size] : 1);
}
