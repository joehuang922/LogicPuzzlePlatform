import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { SukoroCanon } from "../types/canon";
import { useIsMobile } from "../hooks/useIsMobile";
import DigitBar from "./DigitBar";
import { CIRCLE, CROSS, MAX, UNSET, boardOf, brokenCells, cleanValues, colsOf, isGiven, rowsOf, validateSukoro } from "./sukoroRules";

interface SukoroBoardProps {
  canon: SukoroCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const SUKORO_CELL = 38;
export const SUKORO_PAD = 12;
const CELL = SUKORO_CELL;
const PAD = SUKORO_PAD;
const ERROR = "#d32f2f";
const PLAYER = "#2563eb";
const MARK = "#777";
const MARK_KEYS = [
  { label: "○", value: CIRCLE },
  { label: "×", value: CROSS },
];
const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** A number, circle or cross centred in cell (r, c); shared with the editor. */
export function SukoroMark({ r, c, value, given, bad }: { r: number; c: number; value: number; given?: boolean; bad?: boolean }) {
  const x = (c + 0.5) * CELL;
  const y = (r + 0.5) * CELL;
  if (value === CIRCLE) {
    return <circle cx={x} cy={y} r={CELL * 0.2} fill="none" stroke={bad ? ERROR : MARK} strokeWidth={1.8} pointerEvents="none" />;
  }
  if (value === CROSS) {
    const d = CELL * 0.14;
    return (
      <path d={`M${x - d} ${y - d}L${x + d} ${y + d}M${x + d} ${y - d}L${x - d} ${y + d}`} stroke={MARK} strokeWidth={1.8}
        strokeLinecap="round" pointerEvents="none" />
    );
  }
  return (
    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={CELL * 0.58} fontFamily="sans-serif"
      fontWeight={given ? "bold" : undefined} fill={bad ? ERROR : given ? "#111" : PLAYER} pointerEvents="none">
      {value}
    </text>
  );
}

/** Thin grid lines and the border; shared with the editor. */
export function SukoroGrid({ rows, cols }: { rows: number; cols: number }) {
  return (
    <g pointerEvents="none">
      {Array.from({ length: rows - 1 }, (_, i) => (
        <line key={`gh-${i}`} x1={0} y1={(i + 1) * CELL} x2={cols * CELL} y2={(i + 1) * CELL} stroke="#444" strokeWidth={1} />
      ))}
      {Array.from({ length: cols - 1 }, (_, i) => (
        <line key={`gv-${i}`} x1={(i + 1) * CELL} y1={0} x2={(i + 1) * CELL} y2={rows * CELL} stroke="#444" strokeWidth={1} />
      ))}
      <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="none" stroke="#111" strokeWidth={3} />
    </g>
  );
}

export default function SukoroBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: SukoroBoardProps) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;
  const isMobile = useIsMobile();

  const [values, setValues] = useState<Record<string, number>>(() => cleanValues(canon, initialUserValues ?? {}));
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(values);
  }, [values, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateSukoro(canon, values)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [values, canon, onComplete]);

  /** Put a number or mark in a cell without a given; UNSET clears it. */
  const setCell = useCallback(
    (r: number, c: number, value: (was: number) => number) => {
      if (readonly || isGiven(canon, r, c)) return;
      const key = `${c},${r}`;
      setValues((prev) => {
        const was = prev[key] ?? UNSET;
        const v = value(was);
        if (v === was) return prev;
        const next = { ...prev, [key]: v };
        if (v === UNSET) delete next[key];
        return next;
      });
    },
    [readonly, canon]
  );

  const enter = useCallback(
    (value: number) => {
      if (selected) setCell(selected[0], selected[1], () => value);
    },
    [selected, setCell]
  );

  // The next cell without a given in that direction, so the selection never rests on one.
  const move = useCallback(
    ([dr, dc]: [number, number]) => {
      if (!selected) return;
      let [r, c] = [selected[0] + dr, selected[1] + dc];
      while (isGiven(canon, r, c)) [r, c] = [r + dr, c + dc];
      if (canon.cells[r]?.[c] !== undefined) setSelected([r, c]);
    },
    [selected, canon]
  );

  useEffect(() => {
    if (readonly || !selected) return;
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (/^[1-9]$/.test(key)) {
        if (Number(key) <= MAX) enter(Number(key));
      } else if (key === "o") enter(CIRCLE);
      else if (key === "x") enter(CROSS);
      else if (key === "0" || key === "backspace" || key === "delete") enter(UNSET);
      else if (key === "escape") setSelected(null);
      else if (ARROWS[e.key]) move(ARROWS[e.key]);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [readonly, selected, enter, move]);

  const select = (r: number, c: number) => {
    if (readonly || isGiven(canon, r, c)) return;
    setSelected((prev) => (prev && prev[0] === r && prev[1] === c ? null : [r, c]));
  };

  // Right click: unset -> cross -> circle -> unset, leaving a written number alone.
  const cycleMark = (r: number, c: number) =>
    setCell(r, c, (was) => (was === UNSET ? CROSS : was === CROSS ? CIRCLE : was === CIRCLE ? UNSET : was));

  const board = useMemo(() => boardOf(canon, values), [canon, values]);
  const broken = useMemo(() => (liveValidate ? brokenCells(canon, values) : null), [liveValidate, canon, values]);
  const showBar = !readonly && isMobile && selected !== null;

  return (
    // The bar is fixed to the bottom of the window; leave room so it never hides the last rows.
    <div style={{ maxWidth: svgWidth, width: "100%", paddingBottom: showBar ? 66 : 0 }}>
      <svg
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ userSelect: "none", display: "block", border: "1px solid #ccc" }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          {board.flatMap((row, r) =>
            row.map((v, c) => {
              const given = isGiven(canon, r, c);
              const bad = broken?.has(`${r},${c}`);
              const active = selected?.[0] === r && selected[1] === c;
              return (
                <g key={`cell-${r}-${c}`}>
                  <rect
                    x={c * CELL}
                    y={r * CELL}
                    width={CELL}
                    height={CELL}
                    fill={active ? "#e0e8ff" : bad ? "#fde8e8" : "white"}
                    style={{ cursor: readonly || given ? "default" : "pointer" }}
                    onClick={() => select(r, c)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      cycleMark(r, c);
                    }}
                  />
                  {v !== UNSET && <SukoroMark r={r} c={c} value={v} given={given} bad={bad} />}
                </g>
              );
            })
          )}
          <SukoroGrid rows={rows} cols={cols} />
        </g>
      </svg>
      {!readonly && !isMobile && (
        <div style={{ fontSize: "0.8rem", color: "#555", marginTop: 6, textAlign: "center" }}>
          Type 1-4, O (a number) or X (empty). Right-click: × / ○
        </div>
      )}
      {showBar && (
        <DigitBar max={MAX} extra={MARK_KEYS} onDigit={enter} onClear={() => enter(UNSET)} onDismiss={() => setSelected(null)} />
      )}
    </div>
  );
}
