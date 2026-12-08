import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { HeyamaruCanon } from "../types/canon";
import {
  DOT,
  DOUBLE,
  SINGLE,
  cycleState,
  fromValues,
  heyamaruErrors,
  roomIds as computeRoomIds,
  toValues,
  validateHeyamaru,
} from "./heyamaruRules";

interface HeyamaruBoardProps {
  canon: HeyamaruCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

const CELL_SIZE = 36;
const PAD = 12;
const THIN = 1;
const THICK = 3;
const BOARD_BG = "#eee";
const ERROR = "#d33";
// ○ and the outer ring of ◎; the inner ring of ◎ fits a clue digit inside it.
const OUTER_R = CELL_SIZE * 0.4;
const INNER_R = CELL_SIZE * 0.29;

export default function HeyamaruBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: HeyamaruBoardProps) {
  const rows = canon.height;
  const cols = canon.width;
  const svgWidth = cols * CELL_SIZE + PAD * 2;
  const svgHeight = rows * CELL_SIZE + PAD * 2;

  const roomIds = useMemo(() => computeRoomIds(canon), [canon]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const initialStates = useMemo(() => fromValues(canon, initialUserValues ?? {}), []);
  const [states, setStates] = useState<number[][]>(initialStates);
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(states));
  }, [states, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateHeyamaru(canon, states)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [states, canon, onComplete]);

  const errors = useMemo(
    () => (liveValidate ? heyamaruErrors(canon, states) : { rooms: new Set<number>(), cells: new Set<string>() }),
    [liveValidate, canon, states]
  );

  const cycle = useCallback(
    (r: number, c: number, dir: 1 | -1) => {
      if (readonly) return;
      setStates((prev) => {
        const next = prev.map((row) => [...row]);
        next[r][c] = cycleState(next[r][c], dir);
        return next;
      });
    },
    [readonly]
  );

  // Clue per top-left cell "r,c", with its room index (for error marks).
  const clueAt = useMemo(() => {
    const map = new Map<string, { clue: number; room: number }>();
    canon.rooms.forEach((room, id) => {
      if (room.clue !== null && room.clue !== undefined) map.set(`${room.r},${room.c}`, { clue: room.clue, room: id });
    });
    return map;
  }, [canon]);

  const gridLines: JSX.Element[] = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isThick = r === 0 || r === rows || roomIds[r - 1][c] !== roomIds[r][c];
      gridLines.push(
        <line key={`h-${r}-${c}`} x1={c * CELL_SIZE} y1={r * CELL_SIZE} x2={(c + 1) * CELL_SIZE} y2={r * CELL_SIZE}
          stroke="black" strokeWidth={isThick ? THICK : THIN} strokeLinecap="square" />
      );
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const isThick = c === 0 || c === cols || roomIds[r][c - 1] !== roomIds[r][c];
      gridLines.push(
        <line key={`v-${r}-${c}`} x1={c * CELL_SIZE} y1={r * CELL_SIZE} x2={c * CELL_SIZE} y2={(r + 1) * CELL_SIZE}
          stroke="black" strokeWidth={isThick ? THICK : THIN} strokeLinecap="square" />
      );
    }
  }

  const marks: JSX.Element[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const s = states[r][c];
      const cx = c * CELL_SIZE + CELL_SIZE / 2;
      const cy = r * CELL_SIZE + CELL_SIZE / 2;
      const stroke = errors.cells.has(`${r},${c}`) ? ERROR : "black";
      if (s === SINGLE || s === DOUBLE) {
        marks.push(<circle key={`o-${r}-${c}`} cx={cx} cy={cy} r={OUTER_R} fill="none" stroke={stroke} strokeWidth={1.6} pointerEvents="none" />);
      }
      if (s === DOUBLE) {
        marks.push(<circle key={`i-${r}-${c}`} cx={cx} cy={cy} r={INNER_R} fill="none" stroke={stroke} strokeWidth={1.6} pointerEvents="none" />);
      }
      if (s === DOT) {
        marks.push(<circle key={`d-${r}-${c}`} cx={cx} cy={cy} r={3.5} fill="#888" pointerEvents="none" />);
      }
      const clue = clueAt.get(`${r},${c}`);
      if (clue) {
        // A clue inside a circle shrinks to fit the ring (◎'s inner ring is the tightest).
        const size = s === DOUBLE ? CELL_SIZE * 0.36 : s === SINGLE ? CELL_SIZE * 0.44 : CELL_SIZE * 0.5;
        marks.push(
          <text key={`clue-${r}-${c}`} x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
            fontSize={size} fontFamily="sans-serif" fontWeight="bold"
            fill={errors.rooms.has(clue.room) ? ERROR : "black"} pointerEvents="none">
            {clue.clue}
          </text>
        );
      }
    }
  }

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      <svg width="100%" viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block" }}>
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL_SIZE} height={rows * CELL_SIZE} fill={BOARD_BG} />
          {gridLines}
          {marks}
          {!readonly && Array.from({ length: rows * cols }, (_, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            return (
              <rect key={`click-${r}-${c}`} x={c * CELL_SIZE} y={r * CELL_SIZE} width={CELL_SIZE} height={CELL_SIZE}
                fill="transparent" style={{ cursor: "pointer" }}
                onClick={() => cycle(r, c, 1)}
                onContextMenu={(e) => { e.preventDefault(); cycle(r, c, -1); }} />
            );
          })}
        </g>
      </svg>
    </div>
  );
}
