import { SlalomGate } from "../types/canon";

export interface SlalomGateLabel {
  /** Index into the gates array. */
  gate: number;
  r: number;
  c: number;
  arrow: "→" | "←" | "↓" | "↑";
}

/**
 * Where to write each numbered gate's order: the wall cells capping it. As in Nikoli's
 * print, a wall capping several numbered gates stays blank; an unnumbered gate has no label
 * to collide with, so it doesn't count. Mirrored on Android by SlalomEngine.gateLabels.
 */
export function slalomGateLabels(cells: number[][], gates: SlalomGate[]): SlalomGateLabel[] {
  const key = (l: SlalomGateLabel) => `${l.r},${l.c}`;
  const candidates = gates.map((g, gate): SlalomGateLabel[] => {
    if (g.number === null) return [];
    const ends: SlalomGateLabel[] =
      g.orientation === "h"
        ? [
            { gate, r: g.line, c: g.from - 1, arrow: "→" },
            { gate, r: g.line, c: g.to + 1, arrow: "←" },
          ]
        : [
            { gate, r: g.from - 1, c: g.line, arrow: "↓" },
            { gate, r: g.to + 1, c: g.line, arrow: "↑" },
          ];
    return ends.filter((l) => cells[l.r]?.[l.c] === 1);
  });

  const uses = new Map<string, number>();
  for (const l of candidates.flat()) uses.set(key(l), (uses.get(key(l)) ?? 0) + 1);

  return candidates.flat().filter((l) => uses.get(key(l)) === 1);
}
