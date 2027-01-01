import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { OreDangoCanon } from "../types/canon";
import {
  BLACK,
  DOT,
  colsOf,
  cycleState,
  fromValues,
  oreDangoErrors,
  rowsOf,
  toValues,
  validateOreDango,
} from "./oreDangoRules";

interface OreDangoBoardProps {
  canon: OreDangoCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const PITCH = 40;
export const PAD = 8;
export const RING_R = PITCH * 0.36;
const RING_W = 1.6;
const LINE_W = 2.6;
const BLACK_FILL = "#333";
const DOT_FILL = "#888";
const ERROR = "#d33";

/** Centre of lattice point (r, c) inside the padded board. */
export const centre = (r: number, c: number) => ({ x: PAD + c * PITCH + PITCH / 2, y: PAD + r * PITCH + PITCH / 2 });

/** A line between two lattice points: from a circle's rim, or the centre of an empty point, where it bends. */
export function rimToRim(link: number[], circles: number[][]) {
  const a = centre(link[0], link[1]);
  const b = centre(link[2], link[3]);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const ra = circles[link[0]]?.[link[1]] === 1 ? RING_R : 0;
  const rb = circles[link[2]]?.[link[3]] === 1 ? RING_R : 0;
  return { x1: a.x + ux * ra, y1: a.y + uy * ra, x2: b.x - ux * rb, y2: b.y - uy * rb };
}

export default function OreDangoBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: OreDangoBoardProps) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const svgWidth = cols * PITCH + PAD * 2;
  const svgHeight = rows * PITCH + PAD * 2;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialStates = useMemo(() => fromValues(canon, initialUserValues ?? {}), []);
  const [states, setStates] = useState<number[][]>(initialStates);
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(states));
  }, [states, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateOreDango(canon, states)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [states, canon, onComplete]);

  const errors = useMemo(
    () => (liveValidate ? oreDangoErrors(canon, states) : { clues: new Set<string>(), cells: new Set<string>() }),
    [liveValidate, canon, states]
  );

  const cycle = useCallback(
    (r: number, c: number, dir: 1 | -1) => {
      if (readonly || canon.circles[r][c] !== 1) return;
      setStates((prev) => {
        const next = prev.map((row) => [...row]);
        next[r][c] = cycleState(next[r][c], dir);
        return next;
      });
    },
    [readonly, canon]
  );

  const circles: JSX.Element[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (canon.circles[r][c] !== 1) continue;
      const { x, y } = centre(r, c);
      const s = states[r]?.[c] ?? 0;
      const k = `${r},${c}`;
      const bad = errors.cells.has(k) || errors.clues.has(k);
      const clue = canon.clues[r]?.[c] ?? -1;
      circles.push(
        <g key={`p-${k}`} style={{ cursor: readonly ? undefined : "pointer" }}
          onClick={() => cycle(r, c, 1)}
          onContextMenu={(e) => { e.preventDefault(); cycle(r, c, -1); }}>
          <circle cx={x} cy={y} r={RING_R} fill={s === BLACK ? BLACK_FILL : "white"}
            stroke={bad ? ERROR : "black"} strokeWidth={bad ? RING_W * 1.8 : RING_W} />
          {clue >= 0 && (
            <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={PITCH * 0.42}
              fontFamily="sans-serif" fill={s === BLACK ? "white" : errors.clues.has(k) ? ERROR : "black"}
              pointerEvents="none">
              {clue}
            </text>
          )}
          {s === DOT && clue < 0 && <circle cx={x} cy={y} r={3.5} fill={DOT_FILL} pointerEvents="none" />}
          {s === DOT && clue >= 0 && <circle cx={x + RING_R * 0.62} cy={y + RING_R * 0.62} r={2.5} fill={DOT_FILL} pointerEvents="none" />}
        </g>
      );
    }
  }

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      <svg width="100%" viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}>
        {canon.links.map((l, i) => (
          <line key={`l-${i}`} {...rimToRim(l, canon.circles)} stroke="black" strokeWidth={LINE_W} strokeLinecap="round" />
        ))}
        {circles}
      </svg>
    </div>
  );
}
