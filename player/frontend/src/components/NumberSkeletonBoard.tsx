import { useState, useEffect, useMemo, useRef } from "react";
import { NumberSkeletonCanon } from "../types/canon";
import {
  boardGrid, candidates, findSlots, isCell, isSolved, placementsFromValues, slotsAt,
} from "./numberSkeletonRules";

interface NumberSkeletonBoardProps {
  canon: NumberSkeletonCanon;
  /** "p:<slot>" -> number index + 1. */
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  /** Accepted for the common board contract; placements can't clash, so nothing to mark. */
  liveValidate?: boolean;
}

const CELL = 32;
const PAD = 8;
const INK = "#222";
const GRID = "#bbb";
const SELECT_FILL = "#dde8ff";

/**
 * Number Skeleton / Nansuke (type 69). Tap a white cell to select a slot through it
 * (across first; tap again for down), then pick a number: the picker lists only unused
 * numbers of the slot's length that agree with the digits already there, so placements
 * never clash. Black blocks, thin grid and a thick border, like the print; the number
 * list below is grouped by digit count, placed numbers struck through.
 */
export default function NumberSkeletonBoard({ canon, initialUserValues, onValuesChange, onComplete, readonly }: NumberSkeletonBoardProps) {
  const { cells, numbers } = canon;
  const rows = cells.length;
  const cols = cells[0].length;
  const slots = useMemo(() => findSlots(cells), [cells]);
  const [placed, setPlaced] = useState<Map<number, number>>(() =>
    placementsFromValues(initialUserValues ?? {}, slots.length, numbers.length));
  const [selected, setSelected] = useState<number | null>(null);
  const completedRef = useRef(false);
  const firstRef = useRef(true);

  useEffect(() => {
    // The board starts from its initial values: only report the player's changes.
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    const values: Record<string, number> = {};
    for (const [slot, n] of placed) values[`p:${slot}`] = n + 1;
    onValuesChange?.(values);
  }, [placed, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (isSolved(canon, slots, placed)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [placed, slots, canon, onComplete]);

  const grid = useMemo(() => boardGrid(canon, slots, placed), [canon, slots, placed]);
  const used = useMemo(() => new Set(placed.values()), [placed]);
  const slot = selected !== null ? slots[selected] : null;
  const picks = useMemo(() => (slot ? candidates(canon, slots, placed, slot) : []), [canon, slots, placed, slot]);

  const tapCell = (r: number, c: number) => {
    if (readonly || !isCell(cells, r, c)) return;
    const through = slotsAt(slots, r, c);
    if (through.length === 0) return;
    const at = through.findIndex((s) => s.index === selected);
    setSelected(through[at === -1 ? 0 : (at + 1) % through.length].index);
  };

  const place = (n: number | null) => {
    if (selected === null) return;
    setPlaced((prev) => {
      const next = new Map(prev);
      if (n === null) next.delete(selected);
      else next.set(selected, n);
      return next;
    });
  };

  const inSlot = new Set(slot?.cells.map(([r, c]) => `${r},${c}`) ?? []);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  // The list grouped by digit count, like the print; the same number twice is listed twice.
  const groups = new Map<number, number[]>();
  numbers.forEach((n, i) => groups.set(n.length, [...(groups.get(n.length) ?? []), i]));
  const lengths = [...groups.keys()].sort((a, b) => a - b);
  const chipValues = new Set<string>();
  const chips = picks.filter((i) => i !== placed.get(slot?.index ?? -1)).filter((i) => {
    // Identical numbers are one choice: the first unused copy.
    if (chipValues.has(numbers[i])) return false;
    chipValues.add(numbers[i]);
    return true;
  });

  return (
    <div style={{ width: "100%", maxWidth: Math.max(svgWidth, 320) }}>
      <svg width="100%" viewBox={`0 0 ${svgWidth} ${svgHeight}`} style={{ display: "block", userSelect: "none", maxWidth: svgWidth }}>
        <g transform={`translate(${PAD},${PAD})`}>
          {cells.flatMap((row, r) =>
            row.map((v, c) => (
              <g key={`c${r},${c}`} onClick={() => tapCell(r, c)} style={{ cursor: readonly || v !== 1 ? "default" : "pointer" }}>
                <rect x={c * CELL} y={r * CELL} width={CELL} height={CELL}
                  fill={v !== 1 ? INK : inSlot.has(`${r},${c}`) ? SELECT_FILL : "white"} />
                {v === 1 && grid[r][c] && (
                  <text x={(c + 0.5) * CELL} y={(r + 0.5) * CELL} textAnchor="middle" dominantBaseline="central"
                    fontSize={CELL * 0.62} fill="black" pointerEvents="none">
                    {grid[r][c]}
                  </text>
                )}
              </g>
            ))
          )}
          {Array.from({ length: rows - 1 }, (_, i) => (
            <line key={`h${i}`} x1={0} y1={(i + 1) * CELL} x2={cols * CELL} y2={(i + 1) * CELL} stroke={GRID} strokeWidth={1} pointerEvents="none" />
          ))}
          {Array.from({ length: cols - 1 }, (_, i) => (
            <line key={`v${i}`} x1={(i + 1) * CELL} y1={0} x2={(i + 1) * CELL} y2={rows * CELL} stroke={GRID} strokeWidth={1} pointerEvents="none" />
          ))}
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="none" stroke={INK} strokeWidth={2.5} pointerEvents="none" />
        </g>
      </svg>

      {!readonly && (
        <div style={{ margin: "0.75rem 0", minHeight: "2.5rem" }}>
          {slot ? (
            <>
              <div style={{ fontSize: "0.85rem", color: "#555", marginBottom: "0.4rem" }}>
                {slot.length} digits {slot.dir} from R{slot.r + 1}C{slot.c + 1}
                {placed.has(slot.index) ? ` · holds ${numbers[placed.get(slot.index)!]}` : ""}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {chips.map((i) => (
                  <button key={`pick-${i}`} onClick={() => place(i)}
                    style={{ padding: "0.25rem 0.6rem", border: "1px solid #4a90d9", borderRadius: 4, background: "white", cursor: "pointer", fontSize: "0.95rem", fontVariantNumeric: "tabular-nums" }}>
                    {numbers[i]}
                  </button>
                ))}
                {chips.length === 0 && !placed.has(slot.index) && (
                  <span style={{ fontSize: "0.85rem", color: "#888" }}>No unused number fits here.</span>
                )}
                {placed.has(slot.index) && (
                  <button onClick={() => place(null)} style={{ padding: "0.25rem 0.6rem", border: "1px solid #c33", color: "#c33", borderRadius: 4, background: "white", cursor: "pointer" }}>
                    Clear
                  </button>
                )}
              </div>
            </>
          ) : (
            <div style={{ fontSize: "0.85rem", color: "#888" }}>Tap a white cell to pick a number for its slot; tap again to switch across/down.</div>
          )}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem 1.5rem", marginTop: "0.5rem" }}>
        {lengths.map((len) => (
          <div key={`g${len}`} style={{ minWidth: 70 }}>
            <div style={{ fontWeight: "bold", borderBottom: "1px solid #999", marginBottom: "0.25rem" }}>{len}桁</div>
            {groups.get(len)!.map((i) => (
              <div key={`n${i}`} style={{ fontVariantNumeric: "tabular-nums", textDecoration: used.has(i) ? "line-through" : "none", color: used.has(i) ? "#999" : "black" }}>
                {numbers[i]}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
