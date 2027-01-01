import { createContext, useContext } from "react";

/**
 * Relay marks on a sudoku-family board (docs/relay/relay.md, Phase 4). Play mode
 * provides the cells through RelayCellsContext; the four shared sudoku boards
 * (SudokuBoard, GapSudokuBoard, ComboSudokuBoard, ChainSudokuBoard) draw them with
 * RelayCellLayer: the pale highlight under the grid ("under"), then the boxed letters
 * and the arrival animation over the digits ("over"). Outside relay play nothing
 * is provided and nothing is drawn.
 */
export interface RelayCell {
  /** Board cell, whole-board coordinates (combo sudoku: across every subboard). */
  r: number;
  c: number;
  label: string;
  /** "in": its given was carried from an earlier question; "out": its digit goes on. */
  role: "in" | "out";
  /** The carried digit of an "in" cell (for the arrival animation). */
  digit?: number;
}

export interface RelayCellsValue {
  cells: RelayCell[];
  /** Play the arrival animation on the "in" cells (first look after unlocking). */
  arriving: boolean;
}

export const RelayCellsContext = createContext<RelayCellsValue | null>(null);

export function useRelayCells(): RelayCellsValue | null {
  return useContext(RelayCellsContext);
}

// Board-theme literals (cosmetics.ts): pale highlight, paper, ink.
const CARRIED_FILL = "#fff3c4";
const PAPER = "white";
const INK = "#222";

// The carried digit leaves its letter box, grows into the cell and settles on the
// given underneath; a ring pulses as it lands. About 1.6s, once.
const ARRIVAL_CSS = `
.relay-arrival-cover { animation: relay-cover 1.6s ease-in forwards; }
.relay-arrival-digit { transform-box: fill-box; transform-origin: center; opacity: 0;
  animation: relay-fly 1.6s cubic-bezier(.2,.8,.3,1) forwards; }
.relay-arrival-ring { opacity: 0; transform-box: fill-box; transform-origin: center;
  animation: relay-ring 1.6s ease-out forwards; }
@keyframes relay-cover { 0%, 85% { opacity: 1; } 100% { opacity: 0; } }
@keyframes relay-fly {
  0%, 15% { opacity: 1; transform: translate(var(--relay-dx), var(--relay-dy)) scale(0.35); }
  70% { opacity: 1; transform: translate(0, 0) scale(1.35); }
  85% { opacity: 1; transform: translate(0, 0) scale(1); }
  100% { opacity: 0; transform: translate(0, 0) scale(1); }
}
@keyframes relay-ring {
  0%, 65% { opacity: 0; transform: scale(1); }
  75% { opacity: 1; transform: scale(1); }
  100% { opacity: 0; transform: scale(1.6); }
}
@media (prefers-reduced-motion: reduce) {
  .relay-arrival-cover, .relay-arrival-digit, .relay-arrival-ring { animation: none; opacity: 0; }
}
`;

export default function RelayCellLayer({
  part,
  cellX,
  cellY,
  size,
  corner = "tl",
}: {
  part: "under" | "over";
  cellX: (col: number) => number;
  cellY: (row: number) => number;
  size: number;
  /** Where the boxed letter sits; framed sudoku keeps its top-left for cage sums. */
  corner?: "tl" | "br";
}) {
  const relay = useRelayCells();
  if (!relay || relay.cells.length === 0) return null;
  const box = Math.round(size * 0.3);

  if (part === "under") {
    return (
      <g pointerEvents="none">
        {relay.cells
          .filter((cell) => cell.role === "in")
          .map((cell) => (
            <rect
              key={`relay-under-${cell.r}-${cell.c}`}
              x={cellX(cell.c) + 1}
              y={cellY(cell.r) + 1}
              width={size - 2}
              height={size - 2}
              fill={CARRIED_FILL}
            />
          ))}
      </g>
    );
  }

  return (
    <g pointerEvents="none">
      {relay.arriving && <style>{ARRIVAL_CSS}</style>}
      {relay.cells.map((cell) => {
        const x0 = cellX(cell.c);
        const y0 = cellY(cell.r);
        const bx = corner === "tl" ? x0 + 1.5 : x0 + size - box - 1.5;
        const by = corner === "tl" ? y0 + 1.5 : y0 + size - box - 1.5;
        const arriving = relay.arriving && cell.role === "in" && cell.digit != null;
        return (
          <g key={`relay-over-${cell.r}-${cell.c}`}>
            {arriving && (
              <>
                {/* Cover the given, then let the digit fly in from the letter. */}
                <rect x={x0 + 1} y={y0 + 1} width={size - 2} height={size - 2} fill={CARRIED_FILL} className="relay-arrival-cover" />
                <text
                  x={x0 + size / 2}
                  y={y0 + size / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={size / 2}
                  fontFamily="sans-serif"
                  fill={INK}
                  className="relay-arrival-digit"
                  style={{ ["--relay-dx" as string]: `${bx + box / 2 - (x0 + size / 2)}px`, ["--relay-dy" as string]: `${by + box / 2 - (y0 + size / 2)}px` }}
                >
                  {cell.digit}
                </text>
                <rect
                  x={x0 + 1}
                  y={y0 + 1}
                  width={size - 2}
                  height={size - 2}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={3}
                  className="relay-arrival-ring"
                />
              </>
            )}
            <rect x={bx} y={by} width={box} height={box} fill={PAPER} stroke={INK} strokeWidth={1.2} />
            <text
              x={bx + box / 2}
              y={by + box / 2 + 0.5}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={box * 0.78}
              fontWeight="bold"
              fontFamily="sans-serif"
              fill={INK}
            >
              {cell.label}
            </text>
          </g>
        );
      })}
    </g>
  );
}
