import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { DumbbellCanon } from "../types/canon";
import { CountryRoadGrid, COUNTRY_ROAD_CELL, COUNTRY_ROAD_PAD } from "./CountryRoadBoard";
import {
  Dumbbell,
  brokenClues,
  dims,
  dumbbellAt,
  dumbbellCells,
  fromValues,
  placeDumbbell,
  toValues,
  validateDumbbell,
} from "./dumbbellRules";

interface DumbbellBoardProps {
  canon: DumbbellCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

// Country Road's board (rooms, numbers), with dashed thin lines as printed.
export const DUMBBELL_CELL = COUNTRY_ROAD_CELL;
export const DUMBBELL_PAD = COUNTRY_ROAD_PAD;
const CELL = DUMBBELL_CELL;
const PAD = DUMBBELL_PAD;
const INK = "#222";
const ERROR = "#d32f2f";
const MARK = "#888";
const PREVIEW = "#4a90d9";

/** A dumbbell: a bar between the two end cells' centres and a circle on each. */
function DumbbellShape({ d, color, bad }: { d: Dumbbell; color: string; bad?: Set<string> }) {
  const [r1, c1, r2, c2] = d;
  const x1 = (c1 + 0.5) * CELL;
  const y1 = (r1 + 0.5) * CELL;
  const x2 = (c2 + 0.5) * CELL;
  const y2 = (r2 + 0.5) * CELL;
  const end = (r: number, c: number, x: number, y: number) => {
    const isBad = bad?.has(`${r},${c}`);
    return (
      <circle cx={x} cy={y} r={CELL * 0.3} fill={color} stroke={isBad ? ERROR : "white"}
        strokeWidth={isBad ? 3 : 1.5} />
    );
  };
  return (
    <g pointerEvents="none">
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={CELL * 0.12} />
      {end(r1, c1, x1, y1)}
      {end(r2, c2, x2, y2)}
    </g>
  );
}

export default function DumbbellBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: DumbbellBoardProps) {
  const { rows, cols } = dims(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const initial = useMemo(
    () => fromValues(rows, cols, initialUserValues ?? {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [dumbbells, setDumbbells] = useState<Dumbbell[]>(initial.dumbbells);
  const [marks, setMarks] = useState<number[][]>(initial.marks);
  const [drag, setDrag] = useState<{ from: [number, number]; to: [number, number] } | null>(null);
  const completedRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    onValuesChange?.(toValues(dumbbells, marks));
  }, [dumbbells, marks, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateDumbbell(canon, dumbbells)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [dumbbells, canon, onComplete]);

  const cellAt = useCallback(
    (clientX: number, clientY: number): [number, number] | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      const scale = svgWidth / rect.width;
      const c = Math.floor(((clientX - rect.left) * scale - PAD) / CELL);
      const r = Math.floor(((clientY - rect.top) * scale - PAD) / CELL);
      return r >= 0 && r < rows && c >= 0 && c < cols ? [r, c] : null;
    },
    [rows, cols, svgWidth]
  );

  /** The drag's end snapped onto the row or column it mostly moves along. */
  const snap = (from: [number, number], to: [number, number]): [number, number] =>
    Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]) ? [to[0], from[1]] : [from[0], to[1]];

  const onPointerDown = (e: React.PointerEvent) => {
    if (readonly) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (!cell) return;
    setDrag({ from: cell, to: cell });
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (!cell) return;
    const to = snap(drag.from, cell);
    if (to[0] !== drag.to[0] || to[1] !== drag.to[1]) setDrag({ from: drag.from, to });
  };

  // A drag places a dumbbell; a tap removes the dumbbell there, or toggles the × mark.
  const onPointerUp = () => {
    if (!drag) return;
    const { from, to } = drag;
    setDrag(null);
    if (from[0] === to[0] && from[1] === to[1]) {
      const hit = dumbbellAt(dumbbells, from[0], from[1]);
      if (hit) {
        setDumbbells((prev) => prev.filter((d) => d !== hit));
      } else {
        setMarks((prev) => {
          const next = prev.map((row) => [...row]);
          next[from[0]][from[1]] = next[from[0]][from[1]] === 1 ? 0 : 1;
          return next;
        });
      }
      return;
    }
    const d: Dumbbell = [from[0], from[1], to[0], to[1]];
    if (dumbbellCells(d)) setDumbbells((prev) => placeDumbbell(prev, d));
  };

  const broken = useMemo(
    () => (liveValidate ? brokenClues(canon, dumbbells) : null),
    [liveValidate, canon, dumbbells]
  );
  const preview: Dumbbell | null = drag && dumbbellCells([...drag.from, ...drag.to] as Dumbbell)
    ? ([...drag.from, ...drag.to] as Dumbbell)
    : null;

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      <svg
        ref={svgRef}
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ userSelect: "none", display: "block", touchAction: "none", border: "1px solid #ccc" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />
          <CountryRoadGrid canon={canon} badRooms={broken?.rooms} dashed />
          {[...(broken?.cells ?? [])].map((k) => {
            const [r, c] = k.split(",").map(Number);
            return (
              <rect key={`ov-${k}`} x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} fill="none"
                stroke={ERROR} strokeWidth={2.5} pointerEvents="none" />
            );
          })}
          {marks.flatMap((row, r) =>
            row.map((m, c) => {
              if (m !== 1) return null;
              const cx = (c + 0.5) * CELL;
              const cy = (r + 0.5) * CELL;
              const d = CELL * 0.16;
              return (
                <g key={`m-${r}-${c}`} stroke={MARK} strokeWidth={2} pointerEvents="none">
                  <line x1={cx - d} y1={cy - d} x2={cx + d} y2={cy + d} />
                  <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} />
                </g>
              );
            })
          )}
          {dumbbells.map((d) => (
            <DumbbellShape key={d.join(",")} d={d} color={INK} bad={broken?.circles} />
          ))}
          {preview && <DumbbellShape d={preview} color={PREVIEW} />}
          {/* Numbers stay readable over the dumbbells. */}
          {canon.cells.flatMap((row, r) =>
            row.map((n, c) => {
              if (n <= 0) return null;
              const bad = broken?.numbers.has(`${r},${c}`);
              return (
                <text key={`n-${r}-${c}`} x={c * CELL + 4} y={r * CELL + 3} dominantBaseline="hanging"
                  fontSize={CELL * 0.42} fontFamily="sans-serif" fill={bad ? ERROR : "black"}
                  fontWeight={bad ? "bold" : "normal"} stroke="white" strokeWidth={3} paintOrder="stroke"
                  pointerEvents="none">
                  {n}
                </text>
              );
            })
          )}
        </g>
      </svg>
    </div>
  );
}
