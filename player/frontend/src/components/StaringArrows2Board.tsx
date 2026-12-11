import { useState, useEffect, useMemo, useRef } from "react";
import { StaringArrows2Canon } from "../types/canon";
import {
  DOT,
  EMPTY,
  Grid,
  StaringArrows2Errors,
  arrowToward,
  dims,
  fromValues,
  isArrow,
  isWhite,
  staringArrows2Errors,
  toValues,
  validateStaringArrows2,
} from "./staringArrows2Rules";

interface StaringArrows2BoardProps {
  canon: StaringArrows2Canon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const STARING_ARROWS_2_CELL = 40;
export const STARING_ARROWS_2_PAD = 6;
const CELL = STARING_ARROWS_2_CELL;
const PAD = STARING_ARROWS_2_PAD;
const INK = "#222";
const GRID = "#bbb";
const MUTED = "#888";
const ERROR = "#d32f2f";
const ERROR_TINT = "#fde0e0";

/** Rotation of the up-pointing arrow glyph for each arrow state. */
const ROTATION: Record<number, number> = { 1: 0, 2: 90, 3: 180, 4: 270 };

function ArrowGlyph({ r, c, dir, color }: { r: number; c: number; dir: number; color: string }) {
  const cx = c * CELL + CELL / 2;
  const cy = r * CELL + CELL / 2;
  const h = CELL * 0.32;
  const head = CELL * 0.16;
  return (
    <g transform={`translate(${cx},${cy}) rotate(${ROTATION[dir]})`} stroke={color} fill={color}>
      <line x1={0} y1={h} x2={0} y2={-h + head * 0.6} strokeWidth={2.5} strokeLinecap="round" />
      <polygon points={`0,${-h} ${-head * 0.75},${-h + head} ${head * 0.75},${-h + head}`} stroke="none" />
    </g>
  );
}

/**
 * The board: white and black cells, numbers, the player's arrows and dots, the grid and
 * border. Shared by the player board and the editor (which passes no grid).
 */
export function StaringArrows2Grid({
  canon,
  grid,
  errors,
  markedCells,
}: {
  canon: StaringArrows2Canon;
  grid: Grid | null;
  errors?: StaringArrows2Errors | null;
  /** Cells "r,c" framed in a colour (editor problems). */
  markedCells?: Map<string, string>;
}) {
  const { rows, cols } = dims(canon);
  const out: JSX.Element[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = canon.cells[r][c];
      const key = `${r},${c}`;
      const x = c * CELL;
      const y = r * CELL;
      if (!isWhite(canon, r, c)) {
        out.push(<rect key={`b-${key}`} x={x} y={y} width={CELL} height={CELL} fill={INK} />);
        if (v >= 0 && v <= 4) {
          out.push(
            <text key={`n-${key}`} x={x + CELL / 2} y={y + CELL / 2} textAnchor="middle" dominantBaseline="central"
              fontSize={CELL * 0.55} fontFamily="sans-serif" fontWeight="bold"
              fill={errors?.clues.has(key) ? ERROR : "white"}>
              {v}
            </text>
          );
        }
        continue;
      }
      const s = grid?.[r]?.[c] ?? EMPTY;
      out.push(
        <rect key={`w-${key}`} x={x} y={y} width={CELL} height={CELL}
          fill={errors?.dots.has(key) ? ERROR_TINT : "white"} />
      );
      if (isArrow(s)) {
        out.push(<ArrowGlyph key={`a-${key}`} r={r} c={c} dir={s} color={errors?.arrows.has(key) ? ERROR : INK} />);
      } else if (s === DOT) {
        out.push(<circle key={`d-${key}`} cx={x + CELL / 2} cy={y + CELL / 2} r={3.5} fill={MUTED} />);
      }
    }
  }
  for (let r = 1; r < rows; r++) {
    out.push(<line key={`h-${r}`} x1={0} y1={r * CELL} x2={cols * CELL} y2={r * CELL} stroke={GRID} strokeWidth={1} />);
  }
  for (let c = 1; c < cols; c++) {
    out.push(<line key={`v-${c}`} x1={c * CELL} y1={0} x2={c * CELL} y2={rows * CELL} stroke={GRID} strokeWidth={1} />);
  }
  errors?.clues.forEach((key) => {
    const [r, c] = key.split(",").map(Number);
    out.push(
      <rect key={`ec-${key}`} x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} fill="none"
        stroke={ERROR} strokeWidth={3} />
    );
  });
  markedCells?.forEach((color, key) => {
    const [r, c] = key.split(",").map(Number);
    out.push(
      <rect key={`mk-${key}`} x={c * CELL + 2} y={r * CELL + 2} width={CELL - 4} height={CELL - 4} fill="none"
        stroke={color} strokeWidth={3} strokeDasharray="5 3" />
    );
  });
  out.push(
    <rect key="border" x={0} y={0} width={cols * CELL} height={rows * CELL} fill="none" stroke={INK} strokeWidth={3} />
  );
  return <g pointerEvents="none">{out}</g>;
}

/**
 * Where a drag from `start` lands: the cell under (x, y) (cell units) snapped onto the
 * start's row or column, whichever the pointer moved along more, kept on the board.
 */
export function dragTarget(
  rows: number,
  cols: number,
  start: [number, number],
  x: number,
  y: number
): [number, number] {
  const [sr, sc] = start;
  const r = Math.min(rows - 1, Math.max(0, Math.floor(y)));
  const c = Math.min(cols - 1, Math.max(0, Math.floor(x)));
  return Math.abs(r - sr) > Math.abs(c - sc) ? [r, sc] : [sr, c];
}

/**
 * A finished drag from `start` to `end` (same row or column): to the next cell places one
 * arrow in the start cell pointing at it; further places a facing pair at both ends.
 * Returns null when nothing changes (same cell, or the end isn't white).
 */
export function applyDrag(
  canon: StaringArrows2Canon,
  grid: Grid,
  start: [number, number],
  end: [number, number]
): Grid | null {
  const [sr, sc] = start;
  const [er, ec] = end;
  const dist = Math.abs(er - sr) + Math.abs(ec - sc);
  if (dist === 0 || !isWhite(canon, sr, sc) || !isWhite(canon, er, ec)) return null;
  const next = grid.map((row) => [...row]);
  next[sr][sc] = arrowToward(sr, sc, er, ec);
  if (dist >= 2) next[er][ec] = arrowToward(er, ec, sr, sc);
  return next;
}

/** A click: an arrow clears, empty becomes a dot, a dot clears. */
export function applyClick(grid: Grid, r: number, c: number): Grid {
  const next = grid.map((row) => [...row]);
  next[r][c] = grid[r][c] === EMPTY ? DOT : EMPTY;
  return next;
}

export default function StaringArrows2Board({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: StaringArrows2BoardProps) {
  const { rows, cols } = dims(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const initial = useMemo(
    () => fromValues(canon, initialUserValues ?? {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [grid, setGrid] = useState<Grid>(initial);
  const [drag, setDrag] = useState<{ start: [number, number]; end: [number, number] } | null>(null);
  const completedRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    onValuesChange?.(toValues(grid));
  }, [grid, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateStaringArrows2(canon, grid)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [grid, canon, onComplete]);

  const boardPoint = (e: React.PointerEvent<SVGSVGElement>): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scale = svgWidth / rect.width;
    return [((e.clientX - rect.left) * scale - PAD) / CELL, ((e.clientY - rect.top) * scale - PAD) / CELL];
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (readonly) return;
    const p = boardPoint(e);
    if (!p) return;
    const r = Math.floor(p[1]);
    const c = Math.floor(p[0]);
    if (r < 0 || r >= rows || c < 0 || c >= cols || !isWhite(canon, r, c)) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag({ start: [r, c], end: [r, c] });
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const p = boardPoint(e);
    if (!p) return;
    const end = dragTarget(rows, cols, drag.start, p[0], p[1]);
    if (end[0] !== drag.end[0] || end[1] !== drag.end[1]) setDrag({ ...drag, end });
  };

  const onPointerUp = () => {
    if (!drag) return;
    const { start, end } = drag;
    setDrag(null);
    if (start[0] === end[0] && start[1] === end[1]) {
      setGrid((prev) => applyClick(prev, start[0], start[1]));
      return;
    }
    setGrid((prev) => applyDrag(canon, prev, start, end) ?? prev);
  };

  const errors = useMemo(
    () => (liveValidate ? staringArrows2Errors(canon, grid) : null),
    [liveValidate, canon, grid]
  );

  const dragLine =
    drag && (drag.start[0] !== drag.end[0] || drag.start[1] !== drag.end[1]) ? (
      <line
        x1={drag.start[1] * CELL + CELL / 2}
        y1={drag.start[0] * CELL + CELL / 2}
        x2={drag.end[1] * CELL + CELL / 2}
        y2={drag.end[0] * CELL + CELL / 2}
        stroke={MUTED}
        strokeWidth={4}
        strokeLinecap="round"
        opacity={0.5}
        pointerEvents="none"
      />
    ) : null;

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      <svg
        ref={svgRef}
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ userSelect: "none", display: "block", touchAction: "none", cursor: readonly ? undefined : "pointer" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setDrag(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <StaringArrows2Grid canon={canon} grid={grid} errors={errors} />
          {dragLine}
        </g>
      </svg>
    </div>
  );
}
