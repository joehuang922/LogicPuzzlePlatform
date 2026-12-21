import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { BalloonBoxCanon } from "../types/canon";
import { ROOM_SHADE } from "./boardColors";
import {
  BalloonState,
  Walls,
  balloonsOf,
  brokenParts,
  cloneState,
  colsOf,
  emptyState,
  fromValues,
  isGrey,
  rowsOf,
  toValues,
  validateBalloonBox,
} from "./balloonBoxRules";

interface BalloonBoxBoardProps {
  canon: BalloonBoxCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const BALLOON_BOX_CELL = 36;
export const BALLOON_BOX_PAD = 12;
const CELL = BALLOON_BOX_CELL;
const PAD = BALLOON_BOX_PAD;
const THICK = 3;
const INK = "#222";
const ERROR = "#d32f2f";
const ERROR_FILL = "rgba(211, 47, 47, 0.3)";
/** A click within this fraction of a cell from a dashed line between two grey cells
 * toggles the wall there. */
const EDGE_HIT = 0.25;

/**
 * The printed board: grey cells in ROOM_SHADE, dashed grid lines, the outer frame,
 * thick balloon edges (grey against white or the border, plus the given walls) and the
 * numbers. Shared with the editor, which passes no walls.
 */
export function BalloonBoxGrid({
  canon,
  walls,
  badNumbers,
}: {
  canon: BalloonBoxCanon;
  walls?: Walls;
  badNumbers?: Set<string>;
}) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const out: JSX.Element[] = [];
  canon.cells.forEach((row, r) => row.forEach((v, c) => {
    if (v === -1) {
      out.push(<rect key={`g-${r}-${c}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL} fill={ROOM_SHADE} pointerEvents="none" />);
    }
  }));
  for (let i = 1; i < rows; i++) {
    out.push(<line key={`gh-${i}`} x1={0} y1={i * CELL} x2={cols * CELL} y2={i * CELL}
      stroke="#555" strokeWidth={1} strokeDasharray="3,3" pointerEvents="none" />);
  }
  for (let i = 1; i < cols; i++) {
    out.push(<line key={`gv-${i}`} x1={i * CELL} y1={0} x2={i * CELL} y2={rows * CELL}
      stroke="#555" strokeWidth={1} strokeDasharray="3,3" pointerEvents="none" />);
  }
  // Thick edges: below / right of each cell where a balloon ends.
  const edge = (key: string, x1: number, y1: number, x2: number, y2: number) =>
    out.push(<line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeWidth={THICK} strokeLinecap="square" pointerEvents="none" />);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const g = isGrey(canon, r, c);
      if (r + 1 < rows) {
        const gb = isGrey(canon, r + 1, c);
        if (g !== gb || (g && gb && walls?.h[r]?.[c] === 1)) edge(`eh-${r}-${c}`, c * CELL, (r + 1) * CELL, (c + 1) * CELL, (r + 1) * CELL);
      }
      if (c + 1 < cols) {
        const gr = isGrey(canon, r, c + 1);
        if (g !== gr || (g && gr && walls?.v[r]?.[c] === 1)) edge(`ev-${r}-${c}`, (c + 1) * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL);
      }
    }
  }
  out.push(<rect key="frame" x={0} y={0} width={cols * CELL} height={rows * CELL} fill="none" stroke={INK} strokeWidth={THICK} pointerEvents="none" />);
  canon.cells.forEach((row, r) => row.forEach((v, c) => {
    if (v <= 0) return;
    const bad = badNumbers?.has(`${r},${c}`);
    out.push(
      <text key={`n-${r}-${c}`} x={(c + 0.5) * CELL} y={(r + 0.5) * CELL} textAnchor="middle" dominantBaseline="central"
        fontSize={CELL * (v >= 10 ? 0.48 : 0.6)} fontFamily="sans-serif" fill={bad ? ERROR : "black"}
        fontWeight={bad ? "bold" : "normal"} pointerEvents="none">
        {v}
      </text>
    );
  }));
  return <>{out}</>;
}

export default function BalloonBoxBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: BalloonBoxBoardProps) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const [state, setState] = useState<BalloonState>(() =>
    initialUserValues ? fromValues(canon, initialUserValues) : emptyState(rows, cols)
  );
  const completedRef = useRef(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const draggingRef = useRef(false);
  const eraseRef = useRef<boolean | null>(null);
  const lastRef = useRef<{ r: number; c: number } | null>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(state));
  }, [state, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateBalloonBox(canon, state)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [state, canon, onComplete]);

  /** Pointer position in cell units (x = column, y = row). */
  const pointAt = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      const scale = svgWidth / rect.width;
      return {
        x: ((clientX - rect.left) * scale - PAD) / CELL,
        y: ((clientY - rect.top) * scale - PAD) / CELL,
      };
    },
    [svgWidth]
  );

  const cellAt = useCallback(
    (clientX: number, clientY: number): { r: number; c: number } | null => {
      const p = pointAt(clientX, clientY);
      if (!p) return null;
      const r = Math.floor(p.y);
      const c = Math.floor(p.x);
      return r >= 0 && r < rows && c >= 0 && c < cols ? { r, c } : null;
    },
    [pointAt, rows, cols]
  );

  const onPointerDown = (e: React.PointerEvent) => {
    if (readonly) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (!cell) return;
    draggingRef.current = true;
    eraseRef.current = null;
    lastRef.current = cell;
    draggedRef.current = false;
    (e.target as Element).setPointerCapture(e.pointerId);
  };

  // Drag through neighbouring cells: the first edge crossed decides draw or erase.
  const onPointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    const cell = cellAt(e.clientX, e.clientY);
    const last = lastRef.current;
    if (!cell || !last || (cell.r === last.r && cell.c === last.c)) return;
    const dr = cell.r - last.r;
    const dc = cell.c - last.c;
    lastRef.current = cell;
    if (Math.abs(dr) + Math.abs(dc) !== 1) return;
    draggedRef.current = true;
    const horizontal = dr === 0;
    const r = horizontal ? last.r : Math.min(last.r, cell.r);
    const c = horizontal ? Math.min(last.c, cell.c) : last.c;
    const current = horizontal ? state.lines.h[r][c] : state.lines.v[r][c];
    if (eraseRef.current === null) eraseRef.current = current === 1;
    const value = eraseRef.current ? 0 : 1;
    setState((prev) => {
      const next = cloneState(prev);
      (horizontal ? next.lines.h : next.lines.v)[r][c] = value;
      return next;
    });
  };

  // A click without a drag: near a dashed line between two grey cells it toggles the wall;
  // a right click clears the string segments touching the cell.
  const onPointerUp = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const cell = lastRef.current;
    lastRef.current = null;
    if (draggedRef.current || !cell || readonly) return;
    if (e.button === 2) {
      setState((prev) => {
        const next = cloneState(prev);
        const { r, c } = cell;
        if (c > 0) next.lines.h[r][c - 1] = 0;
        if (c < cols - 1) next.lines.h[r][c] = 0;
        if (r > 0) next.lines.v[r - 1][c] = 0;
        if (r < rows - 1) next.lines.v[r][c] = 0;
        return next;
      });
      return;
    }
    const p = pointAt(e.clientX, e.clientY);
    if (!p) return;
    const wall = wallAt(canon, p.x, p.y);
    if (!wall) return;
    setState((prev) => {
      const next = cloneState(prev);
      const g = wall.kind === "h" ? next.walls.h : next.walls.v;
      g[wall.r][wall.c] = g[wall.r][wall.c] === 1 ? 0 : 1;
      return next;
    });
  };

  const broken = useMemo(() => (liveValidate ? brokenParts(canon, state) : null), [liveValidate, canon, state]);
  const badBalloonCells = useMemo(() => {
    if (!broken || broken.balloons.size === 0) return [];
    const b = balloonsOf(canon, state.walls);
    return [...broken.balloons].flatMap((id) => b.cells[id]);
  }, [broken, canon, state.walls]);

  const segment = (key: string, r1: number, c1: number, r2: number, c2: number) => {
    const bad = !!broken && (broken.cells.has(`${r1},${c1}`) || broken.cells.has(`${r2},${c2}`));
    return (
      <line key={key} x1={(c1 + 0.5) * CELL} y1={(r1 + 0.5) * CELL} x2={(c2 + 0.5) * CELL} y2={(r2 + 0.5) * CELL}
        stroke={bad ? ERROR : "#333"} strokeWidth={4} className={bad ? undefined : "player-line"}
        strokeLinecap="round" pointerEvents="none" />
    );
  };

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
        onPointerCancel={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />
          <BalloonBoxGrid canon={canon} walls={state.walls} badNumbers={broken?.numbers} />
          {badBalloonCells.map(([r, c]) => (
            <rect key={`bb-${r}-${c}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL} fill={ERROR_FILL} pointerEvents="none" />
          ))}
          {broken && [...broken.cells].map((k) => {
            const [r, c] = k.split(",").map(Number);
            return <rect key={`bc-${k}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL} fill={ERROR_FILL} pointerEvents="none" />;
          })}
          {state.lines.h.flatMap((row, r) => row.map((x, c) => (x === 1 ? segment(`lh-${r}-${c}`, r, c, r, c + 1) : null)))}
          {state.lines.v.flatMap((row, r) => row.map((x, c) => (x === 1 ? segment(`lv-${r}-${c}`, r, c, r + 1, c) : null)))}
        </g>
      </svg>
    </div>
  );
}

/** The wall slot (between two grey cells) nearest a point in cell units, if the point is
 * within EDGE_HIT of it. */
export function wallAt(
  canon: BalloonBoxCanon,
  x: number,
  y: number
): { kind: "h" | "v"; r: number; c: number } | null {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const r = Math.floor(y);
  const c = Math.floor(x);
  if (r < 0 || r >= rows || c < 0 || c >= cols) return null;
  const fy = y - r;
  const fx = x - c;
  const candidates: { d: number; kind: "h" | "v"; r: number; c: number; a: [number, number]; b: [number, number] }[] = [
    { d: fy, kind: "h", r: r - 1, c, a: [r - 1, c], b: [r, c] },
    { d: 1 - fy, kind: "h", r, c, a: [r, c], b: [r + 1, c] },
    { d: fx, kind: "v", r, c: c - 1, a: [r, c - 1], b: [r, c] },
    { d: 1 - fx, kind: "v", r, c, a: [r, c], b: [r, c + 1] },
  ];
  const best = candidates.filter((k) => k.d <= EDGE_HIT).sort((p, q) => p.d - q.d)[0];
  if (!best) return null;
  if (!isGrey(canon, best.a[0], best.a[1]) || !isGrey(canon, best.b[0], best.b[1])) return null;
  return { kind: best.kind, r: best.r, c: best.c };
}
