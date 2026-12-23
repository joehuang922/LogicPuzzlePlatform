import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { colorLineStatus, colorNonogramRevealStep, nextHint, RunStatus, Step } from "@puzzle/solver";
import { ColorNonogramCanon, ColorNonogramRun } from "../types/canon";
import { useBoardUiState } from "../hooks/useBoardUiState";
import {
  CROSSED, Stroke, UNSET, applyStroke, colorNonogramAnswer, colorNonogramValues, inkOf, isColorNonogramSolved, strokeFor,
} from "./colorNonogramRules";

interface ColorNonogramBoardProps {
  canon: ColorNonogramCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
  /** The gate-computed solution (0 empty, 1..n color), when stored: backs the reveal hint. */
  solution?: number[][] | null;
}

type HintView = { kind: "step"; step: Step; showCells: boolean } | { kind: "message"; text: string };

const TECHNIQUE_LABELS: Record<string, string> = {
  "line-contradiction": "A line doesn't fit its clue",
  "line-complete": "Finish a line",
  "line-overlap": "Overlapping runs",
  "line-empties": "Cells no run can reach",
  "crossing-colors": "One color fits both lines",
  "two-lines": "Where a row meets a column",
  "inconsistent-marks": "Conflicting marks",
  reveal: "Revealed cell",
};

const CELL = 21;
const PAD = 8;
const THUMB_PAD = 4;
const HINT_LINE_FILL = "rgba(255,193,7,0.3)";
const HINT_EDGE = "#f9a825";

/** An x across the cell whose top-left corner is (x, y). */
function Cross({ x, y, color, width = 1.5 }: { x: number; y: number; color: string; width?: number }) {
  const [cx, cy, s] = [x + CELL / 2, y + CELL / 2, CELL * 0.25];
  return (
    <g>
      <line x1={cx - s} y1={cy - s} x2={cx + s} y2={cy + s} stroke={color} strokeWidth={width} />
      <line x1={cx + s} y1={cy - s} x2={cx - s} y2={cy + s} stroke={color} strokeWidth={width} />
    </g>
  );
}

export default function ColorNonogramBoard({
  canon, initialUserValues, onValuesChange, onComplete, readonly, liveValidate, solution,
}: ColorNonogramBoardProps) {
  const { palette, rowClues, colClues } = canon;
  const rows = rowClues.length;
  const cols = colClues.length;

  const [cells, setCells] = useState<number[][]>(() => colorNonogramAnswer(canon, initialUserValues ?? {}).cells);
  const [tool, setTool] = useBoardUiState<number>("colorNonogram.tool", 1);
  const [showHighlight, setShowHighlight] = useBoardUiState("nonogram.showHighlight", true);
  const [showCoords, setShowCoords] = useBoardUiState("nonogram.showCoords", true);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [hint, setHint] = useState<HintView | null>(null);
  const stroke = useRef<Stroke | null>(null);
  const completed = useRef(false);

  useEffect(() => {
    onValuesChange?.(colorNonogramValues({ cells }));
  }, [cells, onValuesChange]);

  useEffect(() => {
    if (readonly || completed.current || !cells.some((row) => row.some((v) => v > 0))) return;
    if (isColorNonogramSolved(canon, cells)) {
      completed.current = true;
      onComplete?.();
    }
  }, [cells, canon, onComplete, readonly]);

  // --- painting ---
  const paint = useCallback((r: number, c: number) => {
    const s = stroke.current;
    if (!s) return;
    setCells((prev) => {
      const next = applyStroke(s, prev[r][c]);
      return next === prev[r][c] ? prev : prev.map((row, i) => (i === r ? row.map((v, j) => (j === c ? next : v)) : row));
    });
  }, []);

  const start = (r: number, c: number, rightButton: boolean) => {
    stroke.current = strokeFor(rightButton ? CROSSED : tool, cells[r][c]);
    paint(r, c);
  };

  useEffect(() => {
    if (readonly) return;
    const end = () => { stroke.current = null; };
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || el?.closest?.("input, textarea, select, [contenteditable]")) return;
      const n = Number(e.key);
      if (n >= 1 && n <= palette.length) setTool(n);
      else if (e.key.toLowerCase() === "x") setTool(CROSSED);
      else if (e.key.toLowerCase() === "e") setTool(UNSET);
    };
    window.addEventListener("mouseup", end);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mouseup", end);
      window.removeEventListener("keydown", key);
    };
  }, [readonly, palette.length, setTool]);

  // --- hint ---
  const requestHint = () => {
    if (isColorNonogramSolved(canon, cells)) {
      setHint({ kind: "message", text: "The puzzle is already solved." });
      return;
    }
    const values = colorNonogramValues({ cells });
    const step = nextHint(71, canon, values) ?? colorNonogramRevealStep(canon, values, solution ?? null);
    if (!step) {
      setHint({ kind: "message", text: "No further hints are available for this puzzle." });
      return;
    }
    // Hints take the player's marks as correct, so a wrong mark can lead to a wrong
    // "deduction". Say there's a mistake instead of teaching from it.
    const wrong = solution && step.placements?.some((p) => (solution[Math.floor(p.cell / cols)]?.[p.cell % cols] || CROSSED) !== p.value);
    setHint(
      wrong
        ? { kind: "message", text: "Your marks so far lead to a deduction that doesn't match the solution, so one of them is a mistake. Check your recent marks." }
        : { kind: "step", step, showCells: false }
    );
  };

  const applyHint = () => {
    if (hint?.kind !== "step" || !hint.step.placements) return;
    const placed = new Map(hint.step.placements.map((p) => [p.cell, p.value]));
    setCells((prev) => prev.map((row, r) => row.map((v, c) => placed.get(r * cols + c) ?? v)));
  };

  // A hint belongs to one board state; drop it once the player changes the board.
  useEffect(() => setHint(null), [cells]);

  // --- layout ---
  const maxRowClue = Math.max(1, ...rowClues.map((c) => c.length));
  const maxColClue = Math.max(1, ...colClues.map((c) => c.length));
  // The solved picture's thumbnail sits in the corner between the clues.
  const thumb = Math.max(
    2,
    Math.min(4, Math.floor((maxRowClue * CELL - THUMB_PAD * 2) / cols), Math.floor((maxColClue * CELL - THUMB_PAD * 2) / rows))
  );
  const clueW = Math.max(maxRowClue * CELL, thumb * cols + THUMB_PAD * 2);
  const clueH = Math.max(maxColClue * CELL, thumb * rows + THUMB_PAD * 2);
  const gridX = PAD + clueW;
  const gridY = PAD + clueH;
  const gridW = cols * CELL;
  const gridH = rows * CELL;
  const width = gridX + gridW + PAD;
  const height = gridY + gridH + PAD;

  const status = useMemo(() => ({
    rows: rowClues.map((clue, r) => colorLineStatus(cells[r], clue, palette.length)),
    cols: colClues.map((clue, c) => colorLineStatus(cells.map((row) => row[c]), clue, palette.length)),
  }), [cells, rowClues, colClues, palette.length]);

  const board = useMemo(() => {
    const out: JSX.Element[] = [];

    const thumbX = PAD + Math.floor((clueW - thumb * cols) / 2);
    const thumbY = PAD + Math.floor((clueH - thumb * rows) / 2);
    out.push(<rect key="thumb" x={thumbX} y={thumbY} width={thumb * cols} height={thumb * rows} fill="#fff" stroke="#ccc" strokeWidth={0.5} />);

    // Clue numbers on their colors: the last run touches the grid. Satisfied runs fade.
    const clue = (runs: ColorNonogramRun[], st: RunStatus[], key: string, at: (back: number) => [number, number]) => {
      runs.forEach((run, i) => {
        const [x, y] = at(runs.length - i);
        const ink = inkOf(palette, run.color);
        out.push(
          <g key={`${key}-${i}`} opacity={st[i] === "satisfied" ? 0.3 : 1}>
            <rect x={x} y={y} width={CELL} height={CELL} fill={ink.hex} />
            <text x={x + CELL / 2} y={y + CELL / 2} textAnchor="middle" dominantBaseline="central" fontSize={CELL * 0.6}
              fontFamily="sans-serif" fontWeight="bold" fill={ink.text}>{run.count}</text>
          </g>
        );
      });
    };
    rowClues.forEach((runs, r) => clue(runs, status.rows[r], `rc-${r}`, (back) => [gridX - back * CELL, gridY + r * CELL]));
    colClues.forEach((runs, c) => clue(runs, status.cols[c], `cc-${c}`, (back) => [gridX + c * CELL, gridY - back * CELL]));

    // Cells and their dots in the thumbnail.
    cells.forEach((row, r) => row.forEach((v, c) => {
      const [x, y] = [gridX + c * CELL, gridY + r * CELL];
      if (v > 0) {
        const { hex } = inkOf(palette, v);
        out.push(<rect key={`f-${r}-${c}`} x={x + 0.75} y={y + 0.75} width={CELL - 1.5} height={CELL - 1.5} fill={hex} />);
        out.push(<rect key={`t-${r}-${c}`} x={thumbX + c * thumb} y={thumbY + r * thumb} width={thumb} height={thumb} fill={hex} />);
      } else if (v === CROSSED) {
        out.push(<Cross key={`x-${r}-${c}`} x={x} y={y} color="#999" />);
      }
    }));

    // Lines: dashed between clue numbers, solid along rows and columns, thick every 5.
    for (let i = 1; i < clueW / CELL; i++) {
      out.push(<line key={`dv-${i}`} x1={gridX - i * CELL} y1={gridY} x2={gridX - i * CELL} y2={gridY + gridH} stroke="#999" strokeWidth={0.5} strokeDasharray="3,3" />);
    }
    for (let i = 1; i < clueH / CELL; i++) {
      out.push(<line key={`dh-${i}`} x1={gridX} y1={gridY - i * CELL} x2={gridX + gridW} y2={gridY - i * CELL} stroke="#999" strokeWidth={0.5} strokeDasharray="3,3" />);
    }
    const ruling = (n: number, count: number) => {
      const major = n % 5 === 0 || n === count;
      return { stroke: major ? "#333" : "#bbb", strokeWidth: major ? 1.5 : 0.5 };
    };
    for (let r = 0; r <= rows; r++) {
      out.push(<line key={`h-${r}`} x1={PAD} y1={gridY + r * CELL} x2={gridX + gridW} y2={gridY + r * CELL} {...ruling(r, rows)} />);
    }
    for (let c = 0; c <= cols; c++) {
      out.push(<line key={`v-${c}`} x1={gridX + c * CELL} y1={PAD} x2={gridX + c * CELL} y2={gridY + gridH} {...ruling(c, cols)} />);
    }
    out.push(<path key="edge" d={`M${gridX} ${PAD}H${gridX + gridW}M${PAD} ${gridY}V${gridY + gridH}`} stroke="#333" strokeWidth={1.5} fill="none" />);

    // A line whose marks can't fit its clue: its clue is outlined, as a red number would
    // vanish on a colored cell.
    if (liveValidate) {
      status.rows.forEach((st, r) => {
        if (st.includes("error")) {
          const w = rowClues[r].length * CELL;
          out.push(<rect key={`er-${r}`} x={gridX - w + 1} y={gridY + r * CELL + 1} width={w - 2} height={CELL - 2} fill="none" stroke="#d32f2f" strokeWidth={3} />);
        }
      });
      status.cols.forEach((st, c) => {
        if (st.includes("error")) {
          const h = colClues[c].length * CELL;
          out.push(<rect key={`ec-${c}`} x={gridX + c * CELL + 1} y={gridY - h + 1} width={CELL - 2} height={h - 2} fill="none" stroke="#d32f2f" strokeWidth={3} />);
        }
      });
    }
    return out;
  }, [cells, status, palette, rowClues, colClues, rows, cols, clueW, clueH, gridX, gridY, gridW, gridH, thumb, liveValidate]);

  const targets = useMemo(() => readonly ? null : cells.map((row, r) => row.map((_, c) => (
    <rect key={`${r}-${c}`} data-cell={`${c},${r}`} x={gridX + c * CELL} y={gridY + r * CELL} width={CELL} height={CELL} fill="transparent" style={{ cursor: "pointer" }} />
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ))), [readonly, rows, cols, gridX, gridY]);

  const cellOf = (e: React.MouseEvent): [number, number] | null => {
    const at = (e.target as Element).getAttribute?.("data-cell")?.split(",").map(Number);
    return at ? [at[1], at[0]] : null;
  };

  const step = hint?.kind === "step" ? hint.step : null;

  const toolButton = (value: number, title: string, face: React.ReactNode, background: string, color = "#777777") => (
    <button
      key={value}
      onClick={() => setTool(value)}
      title={title}
      aria-label={title}
      aria-pressed={tool === value}
      style={{
        width: 36, height: 36, padding: 0, background, color, borderRadius: 4, cursor: "pointer", fontSize: 18, fontWeight: "bold",
        display: "flex", alignItems: "center", justifyContent: "center",
        border: "2px solid white", outline: tool === value ? "3px solid #0066ff" : "1px solid #999",
      }}
    >
      {face}
    </button>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
      <div style={{ maxWidth: width, width: "100%" }}>
        <svg
          width="100%"
          viewBox={`0 0 ${width} ${height}`}
          style={{ border: "1px solid #ccc", userSelect: "none", display: "block" }}
          onContextMenu={(e) => { if (!readonly) e.preventDefault(); }}
          onMouseDown={(e) => {
            const at = cellOf(e);
            if (!at || (e.button !== 0 && e.button !== 2)) return;
            e.preventDefault();
            start(at[0], at[1], e.button === 2);
          }}
          onMouseOver={(e) => {
            const at = cellOf(e);
            setHover(at && { r: at[0], c: at[1] });
            if (at) paint(at[0], at[1]);
          }}
          onMouseLeave={() => setHover(null)}
        >
          {board}
          {!readonly && showHighlight && hover && (
            <g fill="rgba(173,216,230,0.35)" pointerEvents="none">
              <rect x={PAD} y={gridY + hover.r * CELL} width={clueW + gridW} height={CELL} />
              <rect x={gridX + hover.c * CELL} y={PAD} width={CELL} height={clueH + gridH} />
            </g>
          )}
          {step?.focusLines?.map(({ axis, index }) =>
            axis === "row" ? (
              <rect key={`hr-${index}`} x={PAD} y={gridY + index * CELL} width={clueW + gridW} height={CELL} fill={HINT_LINE_FILL} stroke={HINT_EDGE} strokeWidth={1.5} pointerEvents="none" />
            ) : (
              <rect key={`hc-${index}`} x={gridX + index * CELL} y={PAD} width={CELL} height={clueH + gridH} fill={HINT_LINE_FILL} stroke={HINT_EDGE} strokeWidth={1.5} pointerEvents="none" />
            )
          )}
          {hint?.kind === "step" && hint.showCells && step?.placements?.map(({ cell, value }) => {
            const [x, y] = [gridX + (cell % cols) * CELL, gridY + Math.floor(cell / cols) * CELL];
            return (
              <g key={`hp-${cell}`} pointerEvents="none">
                {value > 0
                  ? <rect x={x + 3} y={y + 3} width={CELL - 6} height={CELL - 6} fill={inkOf(palette, value).hex} stroke="#1976d2" strokeWidth={2} />
                  : <Cross x={x} y={y} color="#1976d2" width={2} />}
              </g>
            );
          })}
          {targets}
          {!readonly && showCoords && hover && (() => {
            const text = `${hover.c + 1}, ${hover.r + 1}`;
            const w = text.length * 5.5 + 6;
            const x = Math.min(gridX + (hover.c + 1) * CELL + 3, width - w);
            const y = Math.min(gridY + (hover.r + 1) * CELL + 3, height - 12);
            return (
              <g pointerEvents="none">
                <rect x={x} y={y} width={w} height={12} rx={2} fill="rgba(0,0,0,0.7)" />
                <text x={x + 3} y={y + 9} fontSize={9} fontFamily="monospace" fill="#fefefe">{text}</text>
              </g>
            );
          })()}
        </svg>
      </div>
      {!readonly && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "center" }}>
          {palette.map((name, i) => {
            const ink = inkOf(palette, i + 1);
            return toolButton(i + 1, `Paint ${name} (key ${i + 1}; right-drag crosses)`, i + 1, ink.hex, ink.text);
          })}
          {toolButton(CROSSED, "Cross out empty cells (key X)", "✕", "white")}
          {toolButton(UNSET, "Erase (key E)", (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 20 3 15 14 4l7 7-9 9H8zM9 9l7 7" />
            </svg>
          ), "white")}
          <label style={{ fontSize: 12, marginLeft: 12, cursor: "pointer", userSelect: "none" }}>
            <input type="checkbox" checked={showHighlight} onChange={(e) => setShowHighlight(e.target.checked)} style={{ marginRight: 4 }} />
            Highlight
          </label>
          <label style={{ fontSize: 12, cursor: "pointer", userSelect: "none" }}>
            <input type="checkbox" checked={showCoords} onChange={(e) => setShowCoords(e.target.checked)} style={{ marginRight: 4 }} />
            Coords
          </label>
          <button onClick={requestHint} style={{ ...hintButtonStyle, ...primary, marginLeft: 12 }} title="Point at the next line worth a look">
            Hint
          </button>
          {hint && <button onClick={() => setHint(null)} style={hintButtonStyle}>Clear hint</button>}
        </div>
      )}
      {!readonly && hint && (
        <div
          style={{
            maxWidth: 480, padding: "0.6rem 0.8rem", borderRadius: 6, fontSize: "0.85rem", lineHeight: 1.4,
            background: hint.kind === "message" ? "#fff8e1" : "#e3f2fd",
            border: `1px solid ${hint.kind === "message" ? "#ffe082" : "#90caf9"}`,
          }}
        >
          {hint.kind === "message" ? (
            <div style={{ color: "#333" }}>{hint.text}</div>
          ) : (
            <>
              <div style={{ fontWeight: 600, marginBottom: "0.2rem", color: "#333" }}>{TECHNIQUE_LABELS[hint.step.technique] ?? hint.step.technique}</div>
              <div style={{ color: "#333" }}>{hint.step.explanation}</div>
              {!!hint.step.placements?.length && (
                <div style={{ display: "flex", gap: 8, marginTop: "0.5rem" }}>
                  {!hint.showCells && (
                    <button onClick={() => setHint({ ...hint, showCells: true })} style={hintButtonStyle}>Show cells</button>
                  )}
                  <button onClick={applyHint} style={{ ...hintButtonStyle, ...primary }}>Fill them in</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

const hintButtonStyle = {
  fontSize: "0.8rem", padding: "0.3rem 0.8rem", background: "#f0f0f0", border: "1px solid #ccc", borderRadius: 4, cursor: "pointer",
};
const primary = { background: "#1976d2", color: "white", border: "none" };
