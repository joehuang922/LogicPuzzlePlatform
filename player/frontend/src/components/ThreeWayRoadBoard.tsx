import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { ThreeWayRoadCanon } from "../types/canon";
import { TetroChainKCircles, TetroChainKGrid, TETRO_CHAIN_K_CELL, TETRO_CHAIN_K_PAD } from "./TetroChainKBoard";
import { DOT, SHADED, brokenClues, fromValues, toValues, triangleSet, validateThreeWayRoad } from "./threeWayRoadRules";

interface ThreeWayRoadBoardProps {
  canon: ThreeWayRoadCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

// Tetro Chain K's grid, circles, sizes and colours, plus the ▽ cells.
export const THREE_WAY_ROAD_CELL = TETRO_CHAIN_K_CELL;
export const THREE_WAY_ROAD_PAD = TETRO_CHAIN_K_PAD;
const CELL = THREE_WAY_ROAD_CELL;
const PAD = THREE_WAY_ROAD_PAD;
const SHADE = "#555";
const ERROR = "#d32f2f";
const DOT_COLOR = "#777";

/** Thin grid lines and the border; shared with the editor. */
export function ThreeWayRoadGrid({ canon }: { canon: ThreeWayRoadCanon }) {
  return <TetroChainKGrid canon={canon} />;
}

/** The circle clues with a white halo; [bad] holds indices drawn red. */
export function ThreeWayRoadCircles({ canon, bad }: { canon: ThreeWayRoadCanon; bad?: Set<number> }) {
  return <TetroChainKCircles canon={canon} bad={bad} />;
}

/** An outlined ▽ centred in each triangle cell. */
export function ThreeWayRoadTriangles({ canon }: { canon: ThreeWayRoadCanon }) {
  const half = CELL * 0.3;
  return (
    <>
      {canon.triangles.map(([r, c]) => {
        const cx = (c + 0.5) * CELL;
        const cy = (r + 0.5) * CELL;
        const top = cy - half * 0.8;
        const points = `${cx - half},${top} ${cx + half},${top} ${cx},${cy + half * 0.95}`;
        return (
          <polygon key={`tri-${r}-${c}`} points={points} fill="white" stroke="#111" strokeWidth={1.8}
            strokeLinejoin="miter" pointerEvents="none" />
        );
      })}
    </>
  );
}

export default function ThreeWayRoadBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: ThreeWayRoadBoardProps) {
  const { width: cols, height: rows } = canon;
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;
  const triangles = useMemo(() => triangleSet(canon), [canon]);

  const [states, setStates] = useState<number[][]>(() => {
    const s = fromValues(canon, initialUserValues ?? {});
    for (const [r, c] of canon.triangles) if (s[r]?.[c] !== undefined) s[r][c] = 0;
    return s;
  });
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(states));
  }, [states, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateThreeWayRoad(canon, states)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [states, canon, onComplete]);

  // Left click cycles forward: unset -> shaded -> dot -> unset. Right click backward.
  // ▽ cells are always white and take no input.
  const cycle = useCallback(
    (r: number, c: number, dir: 1 | -1) => {
      if (readonly || triangles.has(`${r},${c}`)) return;
      setStates((prev) => {
        const next = prev.map((row) => [...row]);
        next[r][c] = (next[r][c] + dir + 3) % 3;
        return next;
      });
    },
    [readonly, triangles]
  );

  const broken = useMemo(() => (liveValidate ? brokenClues(canon, states) : null), [liveValidate, canon, states]);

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
              const bad = broken?.cells.has(`${r},${c}`);
              const fixed = triangles.has(`${r},${c}`);
              return (
                <g key={`cell-${r}-${c}`}>
                  <rect
                    x={x}
                    y={y}
                    width={CELL}
                    height={CELL}
                    fill={s === SHADED ? SHADE : "white"}
                    style={{ cursor: readonly || fixed ? "default" : "pointer" }}
                    onClick={() => cycle(r, c, 1)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      cycle(r, c, -1);
                    }}
                  />
                  {bad && (
                    <rect x={x + 3} y={y + 3} width={CELL - 6} height={CELL - 6} fill="none" stroke={ERROR}
                      strokeWidth={2.5} pointerEvents="none" />
                  )}
                  {s === DOT && <circle cx={x + CELL / 2} cy={y + CELL / 2} r={3} fill={DOT_COLOR} pointerEvents="none" />}
                </g>
              );
            })
          )}
          <ThreeWayRoadGrid canon={canon} />
          <ThreeWayRoadTriangles canon={canon} />
          <ThreeWayRoadCircles canon={canon} bad={broken?.circles} />
        </g>
      </svg>
    </div>
  );
}
