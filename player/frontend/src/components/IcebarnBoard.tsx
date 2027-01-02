import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { IcebarnCanon, IcebarnOpening } from "../types/canon";
import { useBoardUiState } from "../hooks/useBoardUiState";
import {
  ALONG,
  CROSS,
  DOT,
  ICE,
  Loop,
  Step,
  brokenClues,
  dims,
  fromValues,
  knownDirections,
  openingCell,
  toValues,
  validateIcebarn,
} from "./icebarnRules";

interface IcebarnBoardProps {
  canon: IcebarnCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const ICEBARN_CELL = 36;
/** Room around the grid for the IN and OUT tags. */
export const ICEBARN_PAD = 40;
const CELL = ICEBARN_CELL;
const PAD = ICEBARN_PAD;
const ERROR = "#d32f2f";
const MARK = "#888";
const ICE_FILL = "#d9d9d9";
const DIRECTION = "#1e88e5";

/** A step outward from the board at each side. */
const OUTWARD = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };

/** Where a border opening is, in board pixels. */
function openingPoint(rows: number, cols: number, { side, index }: IcebarnOpening): [number, number] {
  const mid = (index + 0.5) * CELL;
  if (side === "top") return [mid, 0];
  if (side === "bottom") return [mid, rows * CELL];
  return side === "left" ? [0, mid] : [cols * CELL, mid];
}

/** IN or OUT: a black tag outside the border, pointing into or out of the board. */
function Tag({ at, side, name, bad }: { at: [number, number]; side: IcebarnOpening["side"]; name: "IN" | "OUT"; bad?: boolean }) {
  const [ox, oy] = OUTWARD[side];
  // `out` from the border, `over` along it. Upright text needs more room across than along.
  const at2 = (out: number, over: number) => `${at[0] + ox * out - oy * over},${at[1] + oy * out + ox * over}`;
  const across = oy !== 0;
  const [half, body] = across ? [15, 17] : [9, 27];
  const [near, far] = name === "IN" ? [9, 9 + body] : [2, 2 + body];
  const tip = name === "IN" ? 1 : far + 8;
  const points = name === "IN"
    ? [at2(tip, 0), at2(near, half), at2(far, half), at2(far, -half), at2(near, -half)]
    : [at2(tip, 0), at2(far, half), at2(near, half), at2(near, -half), at2(far, -half)];
  const mid = (near + far) / 2;
  return (
    <g pointerEvents="none">
      <polygon points={points.join(" ")} fill={bad ? ERROR : "#222"} />
      <text x={at[0] + ox * mid} y={at[1] + oy * mid} textAnchor="middle" dominantBaseline="central" fontSize={12}
        fontWeight="bold" fontFamily="sans-serif" fill="white">
        {name}
      </text>
    </g>
  );
}

/** Paper, ice, grid and the two tags; shared with the editor. */
export function IcebarnGrid({ canon, badIce, badTags }: { canon: IcebarnCanon; badIce?: Set<string>; badTags?: Set<string> }) {
  const { rows, cols } = dims(canon);
  const ice = (r: number, c: number) => canon.cells[r]?.[c] === ICE;
  const lines: JSX.Element[] = [];
  const line = (key: string, x: number, y: number, dx: number, dy: number, thick: boolean) =>
    lines.push(
      <line key={key} x1={x * CELL} y1={y * CELL} x2={(x + dx) * CELL} y2={(y + dy) * CELL} stroke="black"
        strokeWidth={thick ? 2.5 : 0.8} strokeLinecap="square" strokeDasharray={thick ? undefined : "3 3"} />
    );
  for (const thick of [false, true]) {
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wall = r === 0 || r === rows || ice(r - 1, c) !== ice(r, c);
        if (wall === thick) line(`h-${r}-${c}`, c, r, 1, 0, thick);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const wall = c === 0 || c === cols || ice(r, c - 1) !== ice(r, c);
        if (wall === thick) line(`v-${r}-${c}`, c, r, 0, 1, thick);
      }
    }
  }
  return (
    <>
      <rect x={-PAD} y={-PAD} width={cols * CELL + 2 * PAD} height={rows * CELL + 2 * PAD} fill="white" />
      {canon.cells.flatMap((row, r) =>
        row.map((x, c) =>
          x === ICE ? (
            <rect key={`i-${r}-${c}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL}
              fill={badIce?.has(`${r},${c}`) ? "#fde0e0" : ICE_FILL} />
          ) : null
        )
      )}
      {lines}
      <Tag at={openingPoint(rows, cols, canon.in)} side={canon.in.side} name="IN" bad={badTags?.has("in")} />
      <Tag at={openingPoint(rows, cols, canon.out)} side={canon.out.side} name="OUT" bad={badTags?.has("out")} />
    </>
  );
}

/** The printed arrows. They go over the line, which runs along their shafts. */
export function IcebarnArrows({ canon, bad }: { canon: IcebarnCanon; bad?: Set<string> }) {
  const arrow = (key: string, x: number, y: number, dx: number, dy: number) => {
    const ink = bad?.has(key) ? ERROR : "#222";
    const at = (along: number, over: number) => `${x + dx * along - dy * over},${y + dy * along + dx * over}`;
    return (
      <g key={key} pointerEvents="none">
        <line x1={x - dx * 11} y1={y - dy * 11} x2={x + dx * 4} y2={y + dy * 4} stroke={ink} strokeWidth={1.8} />
        <polygon points={`${at(12, 0)} ${at(2, 5)} ${at(2, -5)}`} fill={ink} />
      </g>
    );
  };
  return (
    <>
      {canon.arrows.h.flatMap((row, r) =>
        row.map((x, c) => (x ? arrow(`h:${r},${c}`, (c + 1) * CELL, (r + 0.5) * CELL, x === ALONG ? 1 : -1, 0) : null))
      )}
      {canon.arrows.v.flatMap((row, r) =>
        row.map((x, c) => (x ? arrow(`v:${r},${c}`, (c + 0.5) * CELL, (r + 1) * CELL, 0, x === ALONG ? 1 : -1) : null))
      )}
    </>
  );
}

/** A small arrowhead in the middle of a segment, the way the line runs there. */
function DirectionMark({ step: { key, d } }: { step: Step }) {
  const [r, c] = key.slice(2).split(",").map(Number);
  const [x, y] = key[0] === "h" ? [(c + 1) * CELL, (r + 0.5) * CELL] : [(c + 0.5) * CELL, (r + 1) * CELL];
  return (
    <polygon points="0,-6 5.5,4 -5.5,4" transform={`translate(${x},${y}) rotate(${d * 90})`} fill={DIRECTION}
      stroke="white" strokeWidth={1} pointerEvents="none" />
  );
}

export default function IcebarnBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: IcebarnBoardProps) {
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
  const [directionOn, setDirectionOn] = useBoardUiState("icebarn.direction", false);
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
    if (validateIcebarn(canon, loop)) {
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
    () => (liveValidate ? brokenClues(canon, loop) : null),
    [liveValidate, canon, loop]
  );

  const directions = useMemo(
    () => (directionOn && !readonly ? knownDirections(canon, loop) : []),
    [directionOn, readonly, canon, loop]
  );

  const stub = (opening: IcebarnOpening) => {
    const [x, y] = openingPoint(rows, cols, opening);
    const [r, c] = openingCell(rows, cols, opening);
    return (
      <line x1={x} y1={y} x2={(c + 0.5) * CELL} y2={(r + 0.5) * CELL} stroke="#333" strokeWidth={4}
        className="player-line" strokeLinecap="round" pointerEvents="none" />
    );
  };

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
      {!readonly && (
        <label style={{ display: "inline-block", cursor: "pointer", userSelect: "none", fontSize: 12, marginBottom: 6 }}>
          <input type="checkbox" checked={directionOn} onChange={(e) => setDirectionOn(e.target.checked)} style={{ marginRight: 4 }} />
          Direction
        </label>
      )}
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
          <IcebarnGrid canon={canon} badIce={broken?.ice} badTags={broken?.arrows} />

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

          {stub(canon.in)}
          {stub(canon.out)}
          {loop.h.flatMap((row, r) => row.map((x, c) => (x === 1 ? segment(`h:${r},${c}`, r, c, r, c + 1) : null)))}
          {loop.v.flatMap((row, r) => row.map((x, c) => (x === 1 ? segment(`v:${r},${c}`, r, c, r + 1, c) : null)))}
          <IcebarnArrows canon={canon} bad={broken?.arrows} />
          {directions.map((step) => {
            // A printed arrow shows the way by itself.
            const [r, c] = step.key.slice(2).split(",").map(Number);
            return canon.arrows[step.key[0] as "h" | "v"][r][c] === 0 && <DirectionMark key={`d-${step.key}`} step={step} />;
          })}
        </g>
      </svg>
    </div>
  );
}
