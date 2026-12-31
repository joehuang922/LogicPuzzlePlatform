import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { KurodokoCanon } from "../types/canon";
import { DOT, SHADED, brokenCells, colsOf, fromValues, isClue, rowsOf, toValues, validateKurodoko } from "./kurodokoRules";

interface KurodokoBoardProps {
  canon: KurodokoCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const KURODOKO_CELL = 36;
export const KURODOKO_PAD = 14;
const CELL = KURODOKO_CELL;
const PAD = KURODOKO_PAD;
// No rooms, so a dark fill rather than ROOM_SHADE.
const SHADE = "#333";
const ERROR = "#d32f2f";
const DOT_COLOR = "#777";

/** Thin grid lines, the border and the circled clues; shared with the editor. */
export function KurodokoClues({ canon }: { canon: KurodokoCanon }) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  return (
    <>
      {canon.cells.flatMap((row, r) =>
        row.map((v, c) =>
          v <= 0 ? null : (
            <g key={`clue-${r}-${c}`} pointerEvents="none">
              <circle cx={c * CELL + CELL / 2} cy={r * CELL + CELL / 2} r={CELL * 0.43} fill="white" stroke="#222" strokeWidth={1.2} />
              <text
                x={c * CELL + CELL / 2}
                y={r * CELL + CELL / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={CELL * (v >= 10 ? 0.45 : 0.58)}
                fontFamily="sans-serif"
                fontWeight="bold"
                fill="black"
              >
                {v}
              </text>
            </g>
          )
        )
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

export default function KurodokoBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: KurodokoBoardProps) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const [states, setStates] = useState<number[][]>(() => fromValues(canon, initialUserValues ?? {}));
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(canon, states));
  }, [states, canon, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateKurodoko(canon, states)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [states, canon, onComplete]);

  // Left click cycles forward: unset -> shaded -> dot -> unset. Right click backward.
  // Clue cells take no input.
  const cycle = useCallback(
    (r: number, c: number, dir: 1 | -1) => {
      if (readonly || isClue(canon, r, c)) return;
      setStates((prev) => {
        const next = prev.map((row) => [...row]);
        next[r][c] = (next[r][c] + dir + 3) % 3;
        return next;
      });
    },
    [readonly, canon]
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
              const clue = isClue(canon, r, c);
              return (
                <g key={`cell-${r}-${c}`}>
                  <rect
                    x={x}
                    y={y}
                    width={CELL}
                    height={CELL}
                    fill={!clue && s === SHADED ? SHADE : "white"}
                    style={{ cursor: readonly || clue ? "default" : "pointer" }}
                    onClick={() => cycle(r, c, 1)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      cycle(r, c, -1);
                    }}
                  />
                  {!clue && s === DOT && <circle cx={x + CELL / 2} cy={y + CELL / 2} r={3} fill={DOT_COLOR} pointerEvents="none" />}
                </g>
              );
            })
          )}
          <KurodokoClues canon={canon} />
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
