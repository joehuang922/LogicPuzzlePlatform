import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { MiddleLoopCanon } from "../types/canon";
import { CROSS, DOT, Loop, brokenClues, fromValues, toValues, validateMiddleLoop } from "./middleLoopRules";

interface MiddleLoopBoardProps {
  canon: MiddleLoopCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const MIDDLE_LOOP_CELL = 36;
export const MIDDLE_LOOP_PAD = 12;
const CELL = MIDDLE_LOOP_CELL;
const PAD = MIDDLE_LOOP_PAD;
const ERROR = "#d32f2f";
const MARK = "#888";

/** Paper, dashed grid, border and dots; shared with the editor. */
export function MiddleLoopGrid({ canon, badDots }: { canon: MiddleLoopCanon; badDots?: Set<string> }) {
  const w = canon.width * CELL;
  const h = canon.height * CELL;
  const dashed = { stroke: "#999", strokeWidth: 0.75, strokeDasharray: "3,3" };
  return (
    <>
      <rect x={0} y={0} width={w} height={h} fill="white" />
      {Array.from({ length: canon.height - 1 }, (_, r) => (
        <line key={`h-${r}`} x1={0} y1={(r + 1) * CELL} x2={w} y2={(r + 1) * CELL} {...dashed} />
      ))}
      {Array.from({ length: canon.width - 1 }, (_, c) => (
        <line key={`v-${c}`} x1={(c + 1) * CELL} y1={0} x2={(c + 1) * CELL} y2={h} {...dashed} />
      ))}
      <rect x={0} y={0} width={w} height={h} fill="none" stroke="#222" strokeWidth={2} />
      {canon.dots.map(({ dr, dc }, i) => (
        <circle key={`d-${i}`} cx={(dc / 2) * CELL} cy={(dr / 2) * CELL} r={CELL * 0.18}
          fill={badDots?.has(`${dr},${dc}`) ? ERROR : "#222"} pointerEvents="none" />
      ))}
    </>
  );
}

export default function MiddleLoopBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: MiddleLoopBoardProps) {
  const { width: cols, height: rows } = canon;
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
    if (validateMiddleLoop(canon, loop)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [loop, canon, onComplete]);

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

  // A tap without a drag cycles the cell's mark: none -> × -> • -> none (right click back).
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

  const segment = (key: string, r: number, c: number, r2: number, c2: number) => {
    const bad = broken?.segments.has(key);
    return (
      <line key={key} x1={(c + 0.5) * CELL} y1={(r + 0.5) * CELL} x2={(c2 + 0.5) * CELL} y2={(r2 + 0.5) * CELL}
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
          <MiddleLoopGrid canon={canon} badDots={broken?.dots} />

          {marks.flatMap((row, r) =>
            row.map((m, c) => {
              const cx = (c + 0.5) * CELL;
              const cy = (r + 0.5) * CELL;
              if (m === CROSS) {
                const d = CELL * 0.16;
                return (
                  <g key={`m-${r}-${c}`} stroke={MARK} strokeWidth={2} pointerEvents="none">
                    <line x1={cx - d} y1={cy - d} x2={cx + d} y2={cy + d} />
                    <line x1={cx - d} y1={cy + d} x2={cx + d} y2={cy - d} />
                  </g>
                );
              }
              if (m === DOT) {
                return <circle key={`m-${r}-${c}`} cx={cx} cy={cy} r={3.5} fill={MARK} pointerEvents="none" />;
              }
              return null;
            })
          )}

          {loop.h.flatMap((row, r) => row.map((x, c) => (x === 1 ? segment(`h:${r},${c}`, r, c, r, c + 1) : null)))}
          {loop.v.flatMap((row, r) => row.map((x, c) => (x === 1 ? segment(`v:${r},${c}`, r, c, r + 1, c) : null)))}
        </g>
      </svg>
    </div>
  );
}
