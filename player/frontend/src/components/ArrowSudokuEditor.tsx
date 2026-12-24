import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { ArrowSudokuCanon } from "../types/canon";
import {
  ARROW_SIZE as N,
  Arrow,
  arrowCellAt,
  arrowSudokuFormatProblems,
  arrowSudokuWarnings,
  emptyArrowCanon,
  extendArrow,
} from "./arrowSudokuRules";
import SudokuArrowLayer from "./SudokuArrowLayer";

interface ArrowSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

type Mode = "digits" | "arrows";

const CELL = 44;
const PAD = 12;
const THIN = 1;
const THICK = 3;
const RED = "#d32f2f";

function parseCanon(json: string): ArrowSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    const grid = parsed.hints;
    const isCell = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n));
    if (
      Array.isArray(grid) &&
      grid.length === N &&
      grid.every((r: unknown) => Array.isArray(r) && r.length === N) &&
      Array.isArray(parsed.arrows) &&
      parsed.arrows.every((a: unknown) => Array.isArray(a) && a.every(isCell))
    ) {
      return parsed as ArrowSudokuCanon;
    }
  } catch {}
  return null;
}

// Compact JSON: one grid row or arrow per line.
function formatCanon(canon: ArrowSudokuCanon): string {
  const block = (rows: unknown[]) => (rows.length === 0 ? "[]" : `[\n${rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n")}\n  ]`);
  return `{\n  "hints": ${block(canon.hints)},\n  "arrows": ${block(canon.arrows)}\n}`;
}

const chip = (active: boolean): React.CSSProperties => ({
  fontSize: "0.8rem",
  padding: "0.25rem 0.8rem",
  borderRadius: 14,
  border: `1px solid ${active ? "#1976d2" : "#bbb"}`,
  background: active ? "#e3f2fd" : "white",
  color: active ? "#1976d2" : "#333",
  cursor: "pointer",
});

/**
 * Arrow sudoku (type 72) editor: the player board's look. *Digits* mode sets givens;
 * *Arrows* mode draws an arrow by dragging from its circle to its head, diagonals
 * included, and deletes one on a click. Arrows edit freely: overlaps are listed and
 * marked, and block saving (the API rejects them too).
 */
export default function ArrowSudokuEditor({ initialJson, onChange }: ArrowSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() => (initialJson.trim() ? initialJson : formatCanon(emptyArrowCanon())));
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [mode, setMode] = useState<Mode>("digits");
  const [activeCell, setActiveCell] = useState<string | null>(null);
  const [draft, setDraft] = useState<Arrow | null>(null);
  // Where the drag last was, in cells: fast moves are walked in small steps from here.
  const lastPoint = useRef<[number, number]>([0, 0]);

  const updateJson = useCallback((next: ArrowSudokuCanon) => setJsonText(formatCanon(next)), []);

  const setGiven = useCallback(
    (value: number) => {
      if (!activeCell || !canon) return;
      const [col, row] = activeCell.split(",").map(Number);
      const hints = canon.hints.map((r) => [...r]);
      hints[row][col] = value;
      updateJson({ ...canon, hints });
      setActiveCell(null);
    },
    [activeCell, canon, updateJson]
  );

  useEffect(() => {
    if (!activeCell) return;
    function handleKey(e: KeyboardEvent) {
      const digit = parseInt(e.key, 10);
      if (e.key === "Escape" || e.key === "Enter") setActiveCell(null);
      else if (digit >= 1 && digit <= 9) setGiven(digit);
      else if (e.key === "0" || e.key === "Backspace" || e.key === "Delete") setGiven(0);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, setGiven]);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid arrow sudoku JSON (needs hints 9x9 and arrows, lists of [row, col] cells). Fix the textarea below or
          start an empty board.
        </p>
        <div style={{ marginBottom: "1rem" }}>
          <button onClick={() => updateJson(emptyArrowCanon())}>Create empty board</button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const problems = arrowSudokuFormatProblems(canon);
  const warnings = arrowSudokuWarnings(canon);
  const problemCells = new Set(problems.flatMap((p) => p.cells));
  const warnCells = new Set(warnings.flatMap((w) => w.cells));
  const size = N * CELL + PAD * 2;

  // The pointer's position in cells from the board's corner.
  const pointAt = (e: React.PointerEvent<SVGRectElement>): [number, number] => {
    const svg = e.currentTarget.ownerSVGElement!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return [(p.x - PAD) / CELL, (p.y - PAD) / CELL];
  };
  const clampCell = (v: number) => Math.min(N - 1, Math.max(0, Math.floor(v)));

  const onPointerDown = (e: React.PointerEvent<SVGRectElement>) => {
    const [x, y] = pointAt(e);
    const col = clampCell(x);
    const row = clampCell(y);
    if (mode === "digits") {
      const key = `${col},${row}`;
      setActiveCell((prev) => (prev === key ? null : key));
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPoint.current = [x, y];
    setDraft([[row, col]]);
  };

  const onPointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (!draft) return;
    const [x, y] = pointAt(e);
    const [x0, y0] = lastPoint.current;
    lastPoint.current = [x, y];
    const steps = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / 0.1));
    let next = draft;
    for (let i = 1; i <= steps; i++) {
      const cell = arrowCellAt(x0 + ((x - x0) * i) / steps, y0 + ((y - y0) * i) / steps);
      if (cell) next = extendArrow(next, cell);
    }
    if (next !== draft) setDraft(next);
  };

  const onPointerUp = () => {
    if (!draft) return;
    if (draft.length >= 2) {
      updateJson({ ...canon, arrows: [...canon.arrows, draft] });
    } else {
      // A click on an arrow deletes it.
      const [r, c] = draft[0];
      const i = canon.arrows.findIndex((a) => a.some(([ar, ac]) => ar === r && ac === c));
      if (i >= 0) updateJson({ ...canon, arrows: canon.arrows.filter((_, j) => j !== i) });
    }
    setDraft(null);
  };

  // Grid: thin cell lines, thick 3x3 box lines.
  const lines: JSX.Element[] = [];
  for (let i = 1; i < N; i++) {
    const w = i % 3 === 0 ? THICK - 1 : THIN;
    const color = i % 3 === 0 ? "black" : "#bbb";
    lines.push(<line key={`h${i}`} x1={0} y1={i * CELL} x2={N * CELL} y2={i * CELL} stroke={color} strokeWidth={w} />);
    lines.push(<line key={`v${i}`} x1={i * CELL} y1={0} x2={i * CELL} y2={N * CELL} stroke={color} strokeWidth={w} />);
  }

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
        <button style={chip(mode === "digits")} onClick={() => setMode("digits")}>Digits</button>
        <button
          style={chip(mode === "arrows")}
          onClick={() => {
            setMode("arrows");
            setActiveCell(null);
          }}
        >
          Arrows
        </button>
      </div>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        {mode === "digits"
          ? "Click a cell then type 1–9 to set a given (Backspace/0 clears)."
          : "Drag from the circle through the cell centres to the arrowhead, diagonals included. Click an arrow to delete it."}
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p) => <li key={p.message}>{p.message}</li>)}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div style={{ fontSize: "0.8rem", color: "#e69500", marginBottom: "0.5rem" }}>
          <strong>Check for a misread:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {warnings.map((w) => <li key={w.message}>{w.message}</li>)}
          </ul>
        </div>
      )}

      <svg
        width={Math.min(size, 520)}
        viewBox={`0 0 ${size} ${size}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          {Array.from({ length: N * N }, (_, i) => {
            const col = i % N;
            const row = Math.floor(i / N);
            const key = `${col},${row}`;
            const fill = activeCell === key ? "#bbdefb" : problemCells.has(key) ? "#fde0e0" : "white";
            return <rect key={`cell-${key}`} x={col * CELL} y={row * CELL} width={CELL} height={CELL} fill={fill} />;
          })}

          <SudokuArrowLayer cell={CELL} arrows={canon.arrows} />
          {lines}
          <rect x={0} y={0} width={N * CELL} height={N * CELL} fill="none" stroke="black" strokeWidth={THICK} />
          {draft && <SudokuArrowLayer cell={CELL} arrows={[draft]} color="#1976d2" />}

          {canon.hints.map((rowArr, row) =>
            rowArr.map((val, col) =>
              val > 0 ? (
                <text
                  key={`hint-${row}-${col}`}
                  x={col * CELL + CELL / 2}
                  y={row * CELL + CELL / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={22}
                  fontWeight="bold"
                  fontFamily="sans-serif"
                  fill={warnCells.has(`${col},${row}`) ? RED : "black"}
                  stroke="white"
                  strokeWidth={3}
                  paintOrder="stroke"
                  pointerEvents="none"
                >
                  {val}
                </text>
              ) : null
            )
          )}

          <rect
            x={0}
            y={0}
            width={N * CELL}
            height={N * CELL}
            fill="transparent"
            style={{ cursor: "pointer", touchAction: mode === "arrows" ? "none" : undefined }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => setDraft(null)}
          />
        </g>
      </svg>
      <div style={{ marginTop: "0.5rem", fontSize: "0.75rem", color: "#666" }}>
        <strong>Arrows:</strong> {canon.arrows.length}
      </div>
    </div>
  );
}
