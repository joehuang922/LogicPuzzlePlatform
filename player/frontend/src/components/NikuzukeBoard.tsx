import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { NikuzukeCanon } from "../types/canon";
import { Walls, brokenCells, colsOf, fromValues, rowsOf, toValues, validateNikuzuke } from "./nikuzukeRules";

interface NikuzukeBoardProps {
  canon: NikuzukeCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const NIKUZUKE_CELL = 36;
export const NIKUZUKE_PAD = 12;
const CELL = NIKUZUKE_CELL;
const PAD = NIKUZUKE_PAD;
const THICK = 3;
const EDGE_HIT = 10;
/** The printed skeletons' mid-gray; NikuzukeBoard.SKELETON on Android. */
export const SKELETON_COLOR = "#9a9a9a";
const ERROR_FILL = "rgba(211, 47, 47, 0.22)";

/** Skeleton paths, thick gray from centre to centre; shared with the editor. */
export function NikuzukeSkeletons({ canon, color = SKELETON_COLOR }: { canon: NikuzukeCanon; color?: string }) {
  return (
    <>
      {canon.skeletons.map((path, i) => (
        <polyline
          key={`sk-${i}`}
          points={path.map(([r, c]) => `${c * CELL + CELL / 2},${r * CELL + CELL / 2}`).join(" ")}
          fill="none"
          stroke={color}
          strokeWidth={CELL * 0.2}
          strokeLinejoin="miter"
          strokeLinecap="butt"
          pointerEvents="none"
        />
      ))}
    </>
  );
}

/** Dashed inner grid lines and the outer frame. */
export function NikuzukeGrid({ rows, cols }: { rows: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows - 1 }, (_, i) => (
        <line key={`gh-${i}`} x1={0} y1={(i + 1) * CELL} x2={cols * CELL} y2={(i + 1) * CELL}
          stroke="#555" strokeWidth={1} strokeDasharray="3,3" pointerEvents="none" />
      ))}
      {Array.from({ length: cols - 1 }, (_, i) => (
        <line key={`gv-${i}`} x1={(i + 1) * CELL} y1={0} x2={(i + 1) * CELL} y2={rows * CELL}
          stroke="#555" strokeWidth={1} strokeDasharray="3,3" pointerEvents="none" />
      ))}
      <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="none" stroke="black" strokeWidth={THICK} pointerEvents="none" />
    </>
  );
}

/** Black clue numbers, drawn over the skeletons. */
export function NikuzukeClues({ canon }: { canon: NikuzukeCanon }) {
  return (
    <>
      {canon.cells.flatMap((row, r) =>
        row.map((v, c) =>
          v > 0 ? (
            <text key={`clue-${r}-${c}`} x={c * CELL + CELL / 2} y={r * CELL + CELL / 2} textAnchor="middle"
              dominantBaseline="central" fontSize={CELL * (v >= 10 ? 0.48 : 0.6)} fontFamily="sans-serif"
              fill="black" pointerEvents="none">
              {v}
            </text>
          ) : null
        )
      )}
    </>
  );
}

export default function NikuzukeBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: NikuzukeBoardProps) {
  const rows = rowsOf(canon);
  const cols = colsOf(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const [walls, setWalls] = useState<Walls>(() => fromValues(canon, initialUserValues ?? {}));
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(walls));
  }, [walls, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateNikuzuke(canon, walls)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [walls, canon, onComplete]);

  const toggle = useCallback(
    (kind: "h" | "v", r: number, c: number) => {
      if (readonly) return;
      setWalls((prev) => {
        const next: Walls = { h: prev.h.map((row) => [...row]), v: prev.v.map((row) => [...row]) };
        next[kind][r][c] = next[kind][r][c] === 1 ? 0 : 1;
        return next;
      });
    },
    [readonly]
  );

  const broken = useMemo(() => (liveValidate ? brokenCells(canon, walls) : null), [liveValidate, canon, walls]);

  const borders: JSX.Element[] = [];
  walls.h.forEach((row, r) =>
    row.forEach((x, c) => {
      if (x === 1) borders.push(
        <line key={`bh-${r}-${c}`} x1={c * CELL} y1={(r + 1) * CELL} x2={(c + 1) * CELL} y2={(r + 1) * CELL}
          stroke="black" strokeWidth={THICK} strokeLinecap="square" pointerEvents="none" />
      );
    })
  );
  walls.v.forEach((row, r) =>
    row.forEach((x, c) => {
      if (x === 1) borders.push(
        <line key={`bv-${r}-${c}`} x1={(c + 1) * CELL} y1={r * CELL} x2={(c + 1) * CELL} y2={(r + 1) * CELL}
          stroke="black" strokeWidth={THICK} strokeLinecap="square" pointerEvents="none" />
      );
    })
  );

  const targets: JSX.Element[] = [];
  if (!readonly) {
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols; c++) {
        targets.push(
          <rect key={`th-${r}-${c}`} x={c * CELL} y={(r + 1) * CELL - EDGE_HIT / 2} width={CELL} height={EDGE_HIT}
            fill="transparent" style={{ cursor: "pointer" }} onClick={() => toggle("h", r, c)} />
        );
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols - 1; c++) {
        targets.push(
          <rect key={`tv-${r}-${c}`} x={(c + 1) * CELL - EDGE_HIT / 2} y={r * CELL} width={EDGE_HIT} height={CELL}
            fill="transparent" style={{ cursor: "pointer" }} onClick={() => toggle("v", r, c)} />
        );
      }
    }
  }

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      <svg
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ userSelect: "none", display: "block", border: "1px solid #ccc" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />
          {broken &&
            [...broken].map((k) => {
              const [r, c] = k.split(",").map(Number);
              return <rect key={`bad-${k}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL} fill={ERROR_FILL} pointerEvents="none" />;
            })}
          <NikuzukeSkeletons canon={canon} />
          <NikuzukeGrid rows={rows} cols={cols} />
          {borders}
          <NikuzukeClues canon={canon} />
          {targets}
        </g>
      </svg>
    </div>
  );
}
