import { useState, useMemo, useCallback, useEffect } from "react";
import { DiffOneSudokuCanon } from "../types/canon";
import DoubleLineLayer from "./DoubleLineLayer";
import { DIFF_ONE_N, diffOneSudokuConflicts, diffOneSudokuWarnings } from "./diffOneSudokuRules";

interface DiffOneSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const N = DIFF_ONE_N;
const CELL = 44;
const PAD = 12;
const RED = "#d32f2f";
// A click this close to an interior edge (a fraction of a cell) toggles its double line.
const EDGE_REACH = 0.25;

const isGrid = (v: unknown, rows: number, cols: number) =>
  Array.isArray(v) && v.length === rows && v.every((r) => Array.isArray(r) && r.length === cols);

/** The canon if its grids fit the 9x9 board, else null. */
function parseCanon(json: string): DiffOneSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    if (!isGrid(parsed.hints, N, N) || !isGrid(parsed.right, N, N - 1) || !isGrid(parsed.down, N - 1, N)) return null;
    return parsed as DiffOneSudokuCanon;
  } catch {}
  return null;
}

const zeros = (rows: number, cols: number) => Array.from({ length: rows }, () => Array(cols).fill(0));
const emptyCanon = (): DiffOneSudokuCanon => ({ hints: zeros(N, N), right: zeros(N, N - 1), down: zeros(N - 1, N) });

// Compact JSON: one array row per line keeps the grids readable.
function formatCanon(canon: DiffOneSudokuCanon): string {
  const block = (rows: number[][]) => rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n");
  return `{\n  "hints": [\n${block(canon.hints)}\n  ],\n  "right": [\n${block(canon.right)}\n  ],\n  "down": [\n${block(canon.down)}\n  ]\n}`;
}

/**
 * What a click at (x, y) in board units hits: the interior edge within EDGE_REACH of a
 * cell's side, else the cell.
 */
function hitTest(x: number, y: number): { kind: "cell"; row: number; col: number } | { kind: "right" | "down"; row: number; col: number } | null {
  const col = Math.floor(x / CELL);
  const row = Math.floor(y / CELL);
  if (row < 0 || row >= N || col < 0 || col >= N) return null;
  const fx = x / CELL - col;
  const fy = y / CELL - row;
  // The nearest side, if it is close enough and inside the board.
  const sides: { d: number; kind: "right" | "down"; row: number; col: number }[] = [];
  if (col > 0) sides.push({ d: fx, kind: "right", row, col: col - 1 });
  if (col < N - 1) sides.push({ d: 1 - fx, kind: "right", row, col });
  if (row > 0) sides.push({ d: fy, kind: "down", row: row - 1, col });
  if (row < N - 1) sides.push({ d: 1 - fy, kind: "down", row, col });
  sides.sort((a, b) => a.d - b.d);
  if (sides.length > 0 && sides[0].d <= EDGE_REACH) {
    const { kind, row: r, col: c } = sides[0];
    return { kind, row: r, col: c };
  }
  return { kind: "cell", row, col };
}

export default function DiffOneSudokuEditor({ initialJson, onChange }: DiffOneSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() => (initialJson.trim() ? initialJson : formatCanon(emptyCanon())));
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [activeCell, setActiveCell] = useState<string | null>(null);

  const updateJson = useCallback((next: DiffOneSudokuCanon) => setJsonText(formatCanon(next)), []);

  const setHint = useCallback(
    (digit: number) => {
      if (!activeCell || !canon) return;
      const [col, row] = activeCell.split(",").map(Number);
      const hints = canon.hints.map((r) => [...r]);
      hints[row][col] = digit;
      updateJson({ ...canon, hints });
      setActiveCell(null);
    },
    [activeCell, canon, updateJson]
  );

  const toggleLine = useCallback(
    (kind: "right" | "down", row: number, col: number) => {
      if (!canon) return;
      const arr = canon[kind].map((r) => [...r]);
      arr[row][col] = arr[row][col] === 1 ? 0 : 1;
      updateJson({ ...canon, [kind]: arr });
    },
    [canon, updateJson]
  );

  useEffect(() => {
    if (!activeCell) return;
    function handleKey(e: KeyboardEvent) {
      const digit = parseInt(e.key, 10);
      if (digit >= 1 && digit <= N) setHint(digit);
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") setHint(0);
      else if (e.key === "Escape") setActiveCell(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, setHint]);

  // Givens that already repeat a digit or break a pair: almost always a misread.
  const conflicts = useMemo(() => (canon ? diffOneSudokuConflicts(canon.hints, canon) : null), [canon]);
  const warnings = useMemo(() => (canon ? diffOneSudokuWarnings(canon).messages : []), [canon]);

  if (!canon || !conflicts) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid diff-1 sudoku JSON: needs hints 9x9, right 9x8 and down 8x9 of 0/1. Fix the textarea below or start an
          empty board.
        </p>
        <div style={{ marginBottom: "1rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={() => updateJson(emptyCanon())}>Create empty 9x9</button>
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
  const stroke = (i: number) => (i === 0 || i === N ? 3 : i % 3 === 0 ? 2 : 1);

  function handleClick(e: React.MouseEvent<SVGRectElement>) {
    const svg = e.currentTarget.ownerSVGElement;
    const pt = svg?.createSVGPoint();
    const ctm = e.currentTarget.getScreenCTM();
    if (!pt || !ctm) return;
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    const hit = hitTest(p.x, p.y);
    if (!hit) return;
    if (hit.kind === "cell") {
      const key = `${hit.col},${hit.row}`;
      setActiveCell((prev) => (prev === key ? null : key));
    } else {
      setActiveCell(null);
      toggleLine(hit.kind, hit.row, hit.col);
    }
  }

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        Click a cell then type 1–9 to set a given (Backspace/0 clears). Click near the edge between two cells to toggle
        its double line.
      </div>
      {warnings.length > 0 && (
        <ul style={{ fontSize: "0.8rem", color: "#b26a00", margin: "0 0 0.5rem", paddingLeft: "1.2rem" }}>
          {warnings.map((w) => (
            <li key={w}>{w} — check for a misread.</li>
          ))}
        </ul>
      )}

      <svg
        width={Math.min(size, 520)}
        viewBox={`0 0 ${size} ${size}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          {activeCell && (() => {
            const [col, row] = activeCell.split(",").map(Number);
            return <rect x={col * CELL} y={row * CELL} width={CELL} height={CELL} fill="#bbdefb" />;
          })()}

          {Array.from({ length: N + 1 }, (_, i) => (
            <g key={`grid-${i}`}>
              <line x1={0} y1={i * CELL} x2={N * CELL} y2={i * CELL} stroke="black" strokeWidth={stroke(i)} />
              <line x1={i * CELL} y1={0} x2={i * CELL} y2={N * CELL} stroke="black" strokeWidth={stroke(i)} />
            </g>
          ))}

          <DoubleLineLayer cell={CELL} right={canon.right} down={canon.down} broken={conflicts.gaps} />

          {canon.hints.map((rowArr, row) =>
            rowArr.map((val, col) =>
              val > 0 ? (
                <text
                  key={`hint-${row}-${col}`}
                  x={(col + 0.5) * CELL}
                  y={(row + 0.5) * CELL}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={22}
                  fontWeight="bold"
                  fontFamily="sans-serif"
                  fill={conflicts.cells.has(`${col},${row}`) ? RED : "black"}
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
            style={{ cursor: "pointer" }}
            onClick={handleClick}
          />
        </g>
      </svg>
    </div>
  );
}
