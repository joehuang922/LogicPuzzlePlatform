import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { YajisanKazusanCanon } from "../types/canon";
import { ARROWS, DOT, SHADED, brokenCells, colsOf, fromValues, rowsOf, toValues, validateYajisanKazusan } from "./yajisanKazusanRules";

interface YajisanKazusanBoardProps {
  canon: YajisanKazusanCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const YAJISAN_KAZUSAN_CELL = 36;
export const YAJISAN_KAZUSAN_PAD = 14;
const CELL = YAJISAN_KAZUSAN_CELL;
const PAD = YAJISAN_KAZUSAN_PAD;
// No rooms, so a dark fill rather than ROOM_SHADE; a clue on it is white.
const SHADE = "#333";
const ERROR = "#d32f2f";
const DOT_COLOR = "#777";

/** Thin grid lines, the border and the clues, white on shaded cells; shared with the editor. */
export function YajisanKazusanClues({ canon, states }: { canon: YajisanKazusanCanon; states?: number[][] }) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  return (
    <>
      {canon.cells.flatMap((row, r) =>
        row.map((clue, c) => {
          if (!clue) return null;
          // As printed: a left/right arrow above the number, an up/down arrow to its right.
          const above = clue.dir === "left" || clue.dir === "right";
          const fs = CELL * (clue.num >= 10 ? 0.38 : 0.46);
          const x = (c + 0.5) * CELL;
          const y = (r + 0.5) * CELL;
          return (
            <g key={`clue-${r}-${c}`} pointerEvents="none" fill={states?.[r]?.[c] === SHADED ? "white" : "black"}
              textAnchor="middle" fontFamily="sans-serif" fontWeight="bold">
              <text x={above ? x : x - CELL * 0.14} y={above ? y + CELL * 0.17 : y} dominantBaseline="central" fontSize={fs}>
                {clue.num}
              </text>
              <text x={above ? x : x + CELL * 0.27} y={above ? y - CELL * 0.27 : y} dominantBaseline="central" fontSize={CELL * 0.42}>
                {ARROWS[clue.dir]}
              </text>
            </g>
          );
        })
      )}
      {Array.from({ length: rows - 1 }, (_, i) => (
        <line key={`gh-${i}`} x1={0} y1={(i + 1) * CELL} x2={cols * CELL} y2={(i + 1) * CELL} stroke="#444" strokeWidth={1} pointerEvents="none" />
      ))}
      {Array.from({ length: cols - 1 }, (_, i) => (
        <line key={`gv-${i}`} x1={(i + 1) * CELL} y1={0} x2={(i + 1) * CELL} y2={rows * CELL} stroke="#444" strokeWidth={1} pointerEvents="none" />
      ))}
      <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="none" stroke="#111" strokeWidth={3} pointerEvents="none" />
    </>
  );
}

export default function YajisanKazusanBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: YajisanKazusanBoardProps) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const [states, setStates] = useState<number[][]>(() => fromValues(canon, initialUserValues ?? {}));
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(states));
  }, [states, canon, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateYajisanKazusan(canon, states)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [states, canon, onComplete]);

  // Left click cycles forward: unset -> shaded -> dot -> unset. Right click backward.
  // Clue cells too: a clue in a shaded cell is void.
  const cycle = useCallback(
    (r: number, c: number, dir: 1 | -1) => {
      if (readonly) return;
      setStates((prev) => {
        const next = prev.map((row) => [...row]);
        next[r][c] = (next[r][c] + dir + 3) % 3;
        return next;
      });
    },
    [readonly]
  );

  const broken = useMemo(() => (liveValidate ? brokenCells(canon, states) : null), [liveValidate, canon, states]);

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      <svg
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ userSelect: "none", display: "block", border: "1px solid #ccc" }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />
          {states.flatMap((row, r) =>
            row.map((s, c) => {
              const x = c * CELL;
              const y = r * CELL;
              // Beside a clue the dot moves to the corner.
              const at = canon.cells[r][c] ? 0.86 : 0.5;
              return (
                <g key={`cell-${r}-${c}`}>
                  <rect
                    x={x}
                    y={y}
                    width={CELL}
                    height={CELL}
                    fill={s === SHADED ? SHADE : "white"}
                    style={{ cursor: readonly ? "default" : "pointer" }}
                    onClick={() => cycle(r, c, 1)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      cycle(r, c, -1);
                    }}
                  />
                  {s === DOT && <circle cx={x + CELL * at} cy={y + CELL * at} r={3} fill={DOT_COLOR} pointerEvents="none" />}
                </g>
              );
            })
          )}
          <YajisanKazusanClues canon={canon} states={states} />
          {broken &&
            [...broken].map((k) => {
              const [r, c] = k.split(",").map(Number);
              return (
                <rect key={`bad-${k}`} x={c * CELL + 3} y={r * CELL + 3} width={CELL - 6} height={CELL - 6} fill="none"
                  stroke={ERROR} strokeWidth={2.5} pointerEvents="none" />
              );
            })}
        </g>
      </svg>
    </div>
  );
}
