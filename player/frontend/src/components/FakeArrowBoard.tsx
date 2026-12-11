import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { FakeArrowCanon } from "../types/canon";
import { COUNTRY_ROAD_CELL, COUNTRY_ROAD_PAD, CountryRoadGrid } from "./CountryRoadBoard";
import { ROOM_SHADE } from "./boardColors";
import { FakeArrowGlyph } from "./fakeArrowGlyph";
import {
  DOT,
  Loop,
  SHADED,
  brokenClues,
  dims,
  fromValues,
  isArrow,
  toValues,
  validateFakeArrow,
} from "./fakeArrowRules";

interface FakeArrowBoardProps {
  canon: FakeArrowCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

// Country Road's cell and padding: its grid drawer lays out the walls.
export const FAKE_ARROW_CELL = COUNTRY_ROAD_CELL;
export const FAKE_ARROW_PAD = COUNTRY_ROAD_PAD;
const CELL = FAKE_ARROW_CELL;
const PAD = FAKE_ARROW_PAD;
const ERROR = "#d32f2f";
const MARK = "#888";

/** Walls (thick), dashed thin lines and the arrows; shared with the editor. */
export function FakeArrowGrid({
  canon,
  marks,
  badArrows,
  badCells,
}: {
  canon: FakeArrowCanon;
  marks?: number[][];
  badArrows?: Set<string>;
  badCells?: Set<string>;
}) {
  const { rows, cols } = dims(canon);
  // The shared grid prints numbers from `cells`; give it none.
  const walls = useMemo(
    () => ({ cells: Array.from({ length: rows }, () => Array(cols).fill(0)), grids: canon.grids }),
    [rows, cols, canon.grids]
  );
  return (
    <>
      {canon.cells.flatMap((row, r) =>
        row.map((_, c) => {
          const painted = isArrow(canon, r, c) && marks?.[r]?.[c] === SHADED;
          const bad = badCells?.has(`${r},${c}`);
          if (!painted && !bad) return null;
          return (
            <rect key={`s-${r}-${c}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL}
              fill={bad ? "#fde0e0" : ROOM_SHADE} pointerEvents="none" />
          );
        })
      )}
      <CountryRoadGrid canon={walls} dashed />
      {canon.cells.flatMap((row, r) =>
        row.map((a, c) =>
          isArrow(canon, r, c) ? (
            <FakeArrowGlyph key={`a-${r}-${c}`} dir={a} cx={(c + 0.5) * CELL} cy={(r + 0.5) * CELL} size={CELL * 0.72}
              painted={marks?.[r]?.[c] === SHADED} error={badArrows?.has(`${r},${c}`)} />
          ) : null
        )
      )}
    </>
  );
}

export default function FakeArrowBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: FakeArrowBoardProps) {
  const { rows, cols } = dims(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const initial = useMemo(
    () => fromValues(rows, cols, initialUserValues ?? {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [loop, setLoop] = useState<Loop>(initial.loop);
  const [marks, setMarks] = useState<number[][]>(initial.marks);
  const completedRef = useRef(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const draggingRef = useRef(false);
  const eraseRef = useRef<boolean | null>(null);
  const lastRef = useRef<{ r: number; c: number } | null>(null);
  const draggedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(loop, marks));
  }, [loop, marks, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateFakeArrow(canon, loop, marks)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [loop, marks, canon, onComplete]);

  const cellAt = useCallback(
    (clientX: number, clientY: number): { r: number; c: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      const scale = svgWidth / rect.width;
      const c = Math.floor(((clientX - rect.left) * scale - PAD) / CELL);
      const r = Math.floor(((clientY - rect.top) * scale - PAD) / CELL);
      return r >= 0 && r < rows && c >= 0 && c < cols ? { r, c } : null;
    },
    [rows, cols, svgWidth]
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
    const current = horizontal ? loop.h[r][c] : loop.v[r][c];
    if (eraseRef.current === null) eraseRef.current = current === 1;
    const value = eraseRef.current ? 0 : 1;
    setLoop((prev) => {
      const next = { h: prev.h.map((row) => [...row]), v: prev.v.map((row) => [...row]) };
      (horizontal ? next.h : next.v)[r][c] = value;
      return next;
    });
  };

  // A tap without a drag cycles the cell: an arrow white -> black -> • -> white, a plain cell
  // none -> × -> • -> none (right click back).
  const onPointerUp = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const cell = lastRef.current;
    lastRef.current = null;
    if (draggedRef.current || !cell || readonly) return;
    const back = e.button === 2;
    setMarks((prev) => {
      const next = prev.map((row) => [...row]);
      next[cell.r][cell.c] = (next[cell.r][cell.c] + (back ? 2 : 1)) % 3;
      return next;
    });
  };

  const broken = useMemo(
    () => (liveValidate ? brokenClues(canon, loop, marks) : null),
    [liveValidate, canon, loop, marks]
  );

  // Loop segments at a branch draw red (a line style leaves the error stroke red).
  const lineColor = (key: string) => ({
    stroke: broken?.segments.has(key) ? ERROR : "#333",
    className: "player-line",
  });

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
          <FakeArrowGrid canon={canon} marks={marks} badArrows={broken?.arrows} />

          {marks.flatMap((row, r) =>
            row.map((m, c) => {
              const cx = (c + 0.5) * CELL;
              const cy = (r + 0.5) * CELL;
              const arrow = isArrow(canon, r, c);
              if (m === SHADED && !arrow) {
                const d = CELL * 0.16;
                return (
                  <g key={`m-${r}-${c}`} stroke={MARK} strokeWidth={2} pointerEvents="none">
                    <line x1={cx - d} y1={cy - d} x2={cx + d} y2={cy + d} />
                    <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} />
                  </g>
                );
              }
              if (m === DOT) {
                // On an arrow the dot sits in the corner, clear of the glyph.
                return arrow ? (
                  <circle key={`m-${r}-${c}`} cx={c * CELL + CELL * 0.14} cy={r * CELL + CELL * 0.14} r={3} fill={MARK} pointerEvents="none" />
                ) : (
                  <circle key={`m-${r}-${c}`} cx={cx} cy={cy} r={3.5} fill={MARK} pointerEvents="none" />
                );
              }
              return null;
            })
          )}

          {loop.h.flatMap((row, r) =>
            row.map((x, c) =>
              x === 1 ? (
                <line key={`lh-${r}-${c}`} {...lineColor(`h:${r},${c}`)} x1={(c + 0.5) * CELL} y1={(r + 0.5) * CELL} x2={(c + 1.5) * CELL}
                  y2={(r + 0.5) * CELL} strokeWidth={4} strokeLinecap="round" pointerEvents="none" />
              ) : null
            )
          )}
          {loop.v.flatMap((row, r) =>
            row.map((x, c) =>
              x === 1 ? (
                <line key={`lv-${r}-${c}`} {...lineColor(`v:${r},${c}`)} x1={(c + 0.5) * CELL} y1={(r + 0.5) * CELL} x2={(c + 0.5) * CELL}
                  y2={(r + 1.5) * CELL} strokeWidth={4} strokeLinecap="round" pointerEvents="none" />
              ) : null
            )
          )}
        </g>
      </svg>
    </div>
  );
}
