import { useState, useEffect, useMemo, useRef } from "react";
import { DotPlateCanon } from "../types/canon";
import {
  CROSS,
  DotPlateErrors,
  Edges,
  LINE,
  dims,
  dotPlateErrors,
  fromValues,
  isGiven,
  toValues,
  validateDotPlate,
} from "./dotPlateRules";

interface DotPlateBoardProps {
  canon: DotPlateCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const DOT_PLATE_CELL = 36;
export const DOT_PLATE_PAD = 12;
const CELL = DOT_PLATE_CELL;
const PAD = DOT_PLATE_PAD;
const INK = "#222";
const GRID = "#bbb";
const PLAYER = "#888";
const CROSS_INK = "#aaa";
const ERROR = "#d32f2f";
const ERROR_TINT = "#fde0e0";
const THICK = 4;
const DOT_R = CELL * 0.14;

export type EdgeRef = { kind: "h" | "v"; r: number; c: number };

/** The interior edge nearest board point (x, y) in cell units, if within 0.3 of a cell. */
export function edgeAt(rows: number, cols: number, x: number, y: number): EdgeRef | null {
  const c = Math.floor(x);
  const r = Math.floor(y);
  const fx = x - c;
  const fy = y - r;
  const cands: [number, EdgeRef][] = [
    [fy, { kind: "h", r: r - 1, c }],
    [1 - fy, { kind: "h", r, c }],
    [fx, { kind: "v", r, c: c - 1 }],
    [1 - fx, { kind: "v", r, c }],
  ];
  cands.sort((a, b) => a[0] - b[0]);
  const [dist, edge] = cands[0];
  if (dist > 0.3) return null;
  if (edge.kind === "h" && (edge.r < 0 || edge.r >= rows - 1 || edge.c < 0 || edge.c >= cols)) return null;
  if (edge.kind === "v" && (edge.c < 0 || edge.c >= cols - 1 || edge.r < 0 || edge.r >= rows)) return null;
  return edge;
}

/** Endpoints of an interior edge in board pixels. */
function edgeEnds({ kind, r, c }: EdgeRef): [number, number, number, number] {
  return kind === "h"
    ? [c * CELL, (r + 1) * CELL, (c + 1) * CELL, (r + 1) * CELL]
    : [(c + 1) * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL];
}

/**
 * The board: dashed grid, border, the given lines (ink), the player's lines (grey) and
 * crosses, and the dots on top. Shared by the player board and the editor.
 */
export function DotPlateGrid({
  canon,
  edges,
  errors,
  markedPoints,
}: {
  canon: DotPlateCanon;
  /** Player edge states; null draws the givens only (the editor). */
  edges: Edges | null;
  errors?: DotPlateErrors | null;
  /** Grid points "r,c" ringed in a colour (editor problems). */
  markedPoints?: Map<string, string>;
}) {
  const { rows, cols } = dims(canon);
  const out: JSX.Element[] = [];
  out.push(<rect key="paper" x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />);
  errors?.cells.forEach((k) => {
    const [r, c] = k.split(",").map(Number);
    out.push(<rect key={`et-${k}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL} fill={ERROR_TINT} />);
  });
  const lineEls: JSX.Element[] = [];
  for (const kind of ["h", "v"] as const) {
    const n = kind === "h" ? rows - 1 : rows;
    const m = kind === "h" ? cols : cols - 1;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < m; c++) {
        const [x1, y1, x2, y2] = edgeEnds({ kind, r, c });
        const key = `${kind}:${r},${c}`;
        const given = isGiven(canon, kind, r, c);
        const state = given ? LINE : edges?.[kind][r]?.[c] ?? 0;
        if (state === LINE) {
          const color = errors?.lines.has(key) ? ERROR : given ? INK : PLAYER;
          lineEls.push(
            <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={THICK} strokeLinecap="round" />
          );
          continue;
        }
        out.push(<line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={GRID} strokeWidth={1} strokeDasharray="3,3" />);
        if (state === CROSS) {
          const cx = (x1 + x2) / 2;
          const cy = (y1 + y2) / 2;
          const d = CELL * 0.1;
          lineEls.push(
            <g key={`x-${key}`} stroke={CROSS_INK} strokeWidth={1.5}>
              <line x1={cx - d} y1={cy - d} x2={cx + d} y2={cy + d} />
              <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} />
            </g>
          );
        }
      }
    }
  }
  out.push(...lineEls);
  out.push(
    <rect key="border" x={0} y={0} width={cols * CELL} height={rows * CELL} fill="none" stroke={INK} strokeWidth={THICK} />
  );
  canon.dots.forEach((row, r) =>
    row.forEach((d, c) => {
      const mark = markedPoints?.get(`${r},${c}`);
      if (mark) {
        out.push(
          <circle key={`mk-${r}-${c}`} cx={c * CELL} cy={r * CELL} r={DOT_R + 5} fill="none" stroke={mark}
            strokeWidth={2} strokeDasharray="4 2" />
        );
      }
      if (d !== 1) return;
      const bad = errors?.dots.has(`${r},${c}`);
      out.push(
        <circle key={`d-${r}-${c}`} cx={c * CELL} cy={r * CELL} r={DOT_R} fill={INK}
          stroke={bad ? ERROR : "none"} strokeWidth={bad ? 3 : 0} />
      );
    })
  );
  return <g pointerEvents="none">{out}</g>;
}

export default function DotPlateBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: DotPlateBoardProps) {
  const { rows, cols } = dims(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const initial = useMemo(
    () => fromValues(canon, initialUserValues ?? {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [edges, setEdges] = useState<Edges>(initial);
  const completedRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    onValuesChange?.(toValues(canon, edges));
  }, [edges, canon, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateDotPlate(canon, edges)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [edges, canon, onComplete]);

  // A click cycles the nearest edge: empty -> line -> cross -> empty (backward on
  // right-click). Given lines take no input.
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readonly) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scale = svgWidth / rect.width;
    const x = ((e.clientX - rect.left) * scale - PAD) / CELL;
    const y = ((e.clientY - rect.top) * scale - PAD) / CELL;
    const edge = edgeAt(rows, cols, x, y);
    if (!edge || isGiven(canon, edge.kind, edge.r, edge.c)) return;
    const step = e.button === 2 ? 2 : 1;
    setEdges((prev) => {
      const next = { h: prev.h.map((row) => [...row]), v: prev.v.map((row) => [...row]) };
      next[edge.kind][edge.r][edge.c] = (next[edge.kind][edge.r][edge.c] + step) % 3;
      return next;
    });
  };

  const errors = useMemo(() => (liveValidate ? dotPlateErrors(canon, edges) : null), [liveValidate, canon, edges]);

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      <svg
        ref={svgRef}
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ userSelect: "none", display: "block", touchAction: "none", border: "1px solid #ccc", cursor: readonly ? undefined : "pointer" }}
        onPointerDown={onPointerDown}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <DotPlateGrid canon={canon} edges={edges} errors={errors} />
        </g>
      </svg>
    </div>
  );
}
