import { useState, useMemo, useCallback, useEffect } from "react";
import { DiagonalSudokuCanon } from "../types/canon";
import { diagonalRepeatedGivens } from "./diagonalSudokuRules";

interface DiagonalSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const N = 9;
const CELL = 44;
const PAD = 12;
const THIN = 1;
const THICK = 3;
const RED = "#d32f2f";

const isGrid = (v: unknown, rows: number, cols: number) =>
  Array.isArray(v) && v.length === rows && v.every((r) => Array.isArray(r) && r.length === cols);

function parseCanon(json: string): DiagonalSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    if (isGrid(parsed.hints, N, N)) return { hints: parsed.hints };
  } catch {}
  return null;
}

function emptyCanon(): DiagonalSudokuCanon {
  return { hints: Array.from({ length: N }, () => Array(N).fill(0)) };
}

// Compact JSON: one array row per line keeps the grid readable.
function formatCanon(canon: DiagonalSudokuCanon): string {
  return `{\n  "hints": [\n${canon.hints.map((r) => `    ${JSON.stringify(r)}`).join(",\n")}\n  ]\n}`;
}

/**
 * Diagonal sudoku (type 63) editor: the 9x9 board with its dotted diagonals; click a cell
 * and type a given. No format problems (the canon is just the givens); repeated givens
 * (row, column, box or diagonal) and an empty board are warnings.
 */
export default function DiagonalSudokuEditor({ initialJson, onChange }: DiagonalSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() => (initialJson.trim() ? initialJson : formatCanon(emptyCanon())));
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [activeCell, setActiveCell] = useState<string | null>(null);

  const setHint = useCallback(
    (digit: number) => {
      if (!activeCell || !canon) return;
      const [col, row] = activeCell.split(",").map(Number);
      const hints = canon.hints.map((r) => [...r]);
      hints[row][col] = digit;
      setJsonText(formatCanon({ hints }));
      setActiveCell(null);
    },
    [activeCell, canon]
  );

  useEffect(() => {
    if (!activeCell) return;
    function handleKey(e: KeyboardEvent) {
      const digit = parseInt(e.key, 10);
      if (digit >= 1 && digit <= 9) setHint(digit);
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") setHint(0);
      else if (e.key === "Escape") setActiveCell(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, setHint]);

  const repeated = useMemo(() => (canon ? diagonalRepeatedGivens(canon) : new Set<string>()), [canon]);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid diagonal sudoku JSON (needs hints 9x9). Fix the textarea below or start an empty board.
        </p>
        <div style={{ marginBottom: "1rem" }}>
          <button onClick={() => setJsonText(formatCanon(emptyCanon()))}>Create empty board</button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const size = N * CELL + PAD * 2;
  const noGivens = canon.hints.every((r) => r.every((v) => !v));

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        Click a cell then type 1–9 to set a given (Backspace/0 clears). Both diagonals must also hold 1–9.
      </div>

      {repeated.size > 0 && (
        <div style={{ fontSize: "0.8rem", color: "#e69500", marginBottom: "0.5rem" }}>
          {repeated.size} given{repeated.size === 1 ? "" : "s"} marked red repeat a digit in a row, column, box or
          diagonal — check for a misread.
        </div>
      )}
      {noGivens && (
        <div style={{ fontSize: "0.8rem", color: "#e69500", marginBottom: "0.5rem" }}>No givens yet.</div>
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
            return (
              <rect key={`cell-${key}`} x={col * CELL} y={row * CELL} width={CELL} height={CELL}
                fill={activeCell === key ? "#bbdefb" : "white"} />
            );
          })}

          <line x1={0} y1={0} x2={N * CELL} y2={N * CELL} stroke="#aaa" strokeWidth={2} strokeDasharray="2 3" />
          <line x1={N * CELL} y1={0} x2={0} y2={N * CELL} stroke="#aaa" strokeWidth={2} strokeDasharray="2 3" />

          {Array.from({ length: N + 1 }, (_, i) => {
            const w = i % 3 === 0 ? THICK : THIN;
            const color = i % 3 === 0 ? "black" : "#bbb";
            return (
              <g key={`grid-${i}`}>
                <line x1={0} y1={i * CELL} x2={N * CELL} y2={i * CELL} stroke={color} strokeWidth={w} strokeLinecap="square" />
                <line x1={i * CELL} y1={0} x2={i * CELL} y2={N * CELL} stroke={color} strokeWidth={w} strokeLinecap="square" />
              </g>
            );
          })}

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
                  fill={repeated.has(`${col},${row}`) ? RED : "black"}
                  pointerEvents="none"
                >
                  {val}
                </text>
              ) : null
            )
          )}

          {Array.from({ length: N * N }, (_, i) => {
            const col = i % N;
            const row = Math.floor(i / N);
            const key = `${col},${row}`;
            return (
              <rect key={`hit-${key}`} x={col * CELL} y={row * CELL} width={CELL} height={CELL} fill="transparent"
                style={{ cursor: "pointer" }} onClick={() => setActiveCell((prev) => (prev === key ? null : key))} />
            );
          })}
        </g>
      </svg>
    </div>
  );
}
