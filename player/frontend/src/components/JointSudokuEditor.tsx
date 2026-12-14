import { useState, useMemo, useCallback, useEffect } from "react";
import { JointSudokuCanon } from "../types/canon";
import {
  GAP,
  GAP_CELL,
  gapBoard,
  BoxPlates,
  cellX,
  cellY,
  cellCx,
  cellCy,
  rightGapCenter,
  downGapCenter,
} from "./gapGrid";
import { JointBar } from "./JointSudokuBoard";
import { jointDims, jointSudokuConflicts } from "./jointSudokuRules";

interface JointSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const PAD = 12;
const RED = "#d32f2f";

const MIN_SIZE = 4;
const MAX_SIZE = 9;
const DEFAULT_SIZE = 7;

const isGrid = (v: unknown, rows: number, cols: number) =>
  Array.isArray(v) && v.length === rows && v.every((r) => Array.isArray(r) && r.length === cols);

/** The canon if its grids fit one N x N board (4..9), else null. */
function parseCanon(json: string): JointSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    const n = Array.isArray(parsed.hints) ? parsed.hints.length : 0;
    if (n < MIN_SIZE || n > MAX_SIZE) return null;
    if (!isGrid(parsed.hints, n, n) || !isGrid(parsed.right, n, n - 1) || !isGrid(parsed.down, n - 1, n)) return null;
    return parsed as JointSudokuCanon;
  } catch {}
  return null;
}

const resize = (rows: number[][] | undefined, h: number, w: number, keep: (v: number) => boolean) =>
  Array.from({ length: h }, (_, r) =>
    Array.from({ length: w }, (_, c) => {
      const v = rows?.[r]?.[c] ?? 0;
      return keep(v) ? v : 0;
    })
  );

/** `canon` on an N x N board: the top-left of its givens and joints kept. */
function reshaped(canon: JointSudokuCanon | null, n: number): JointSudokuCanon {
  return {
    hints: resize(canon?.hints, n, n, (v) => v >= 1 && v <= n),
    right: resize(canon?.right, n, n - 1, (v) => v === 1),
    down: resize(canon?.down, n - 1, n, (v) => v === 1),
  };
}

// Compact JSON: one array row per line keeps the grids readable.
function formatCanon(canon: JointSudokuCanon): string {
  const block = (rows: number[][]) => rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n");
  return `{\n  "hints": [\n${block(canon.hints)}\n  ],\n  "right": [\n${block(canon.right)}\n  ],\n  "down": [\n${block(canon.down)}\n  ]\n}`;
}

export default function JointSudokuEditor({ initialJson, onChange }: JointSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() =>
    initialJson.trim() ? initialJson : formatCanon(reshaped(null, DEFAULT_SIZE))
  );
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);
  const n = canon?.hints.length ?? DEFAULT_SIZE;
  const dims = useMemo(() => (canon ? jointDims(canon) : null), [canon]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [activeCell, setActiveCell] = useState<string | null>(null);

  const updateJson = useCallback((next: JointSudokuCanon) => setJsonText(formatCanon(next)), []);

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

  const toggleJoint = useCallback(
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
      if (digit >= 1 && digit <= n) setHint(digit);
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") setHint(0);
      else if (e.key === "Escape") setActiveCell(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, setHint, n]);

  // Givens that already repeat a digit or break a joint: almost always a misread.
  const conflicts = useMemo(() => (canon ? jointSudokuConflicts(canon.hints, canon) : null), [canon]);

  if (!canon || !conflicts || !dims) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid joint sudoku JSON: needs hints N x N (N from 4 to 9), right N x N-1 and down N-1 x N of 0/1.
          Fix the textarea below or start an empty board.
        </p>
        <div style={{ marginBottom: "1rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={() => updateJson(reshaped(null, DEFAULT_SIZE))}>Create empty 7x7</button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const size = gapBoard(n) + PAD * 2;
  const conflictCount = conflicts.cells.size + conflicts.gaps.size;
  const noGivens = canon.hints.every((row) => row.every((v) => v === 0));

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "0.6rem", fontSize: "0.85rem" }}>
        <label>
          Size{" "}
          <select
            value={n}
            onChange={(e) => {
              setActiveCell(null);
              updateJson(reshaped(canon, Number(e.target.value)));
            }}
          >
            {Array.from({ length: MAX_SIZE - MIN_SIZE + 1 }, (_, i) => MAX_SIZE - i).map((k) => (
              <option key={k} value={k}>
                {k}x{k}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        Click a cell then type 1–{n} to set a given (Backspace/0 clears). Click a gap between two cells to toggle
        its joint.
      </div>
      {conflictCount > 0 && (
        <div style={{ fontSize: "0.8rem", color: RED, marginBottom: "0.5rem" }}>
          Givens marked red repeat a digit, are joined but not consecutive, or are consecutive without a joint —
          check for a misread.
        </div>
      )}
      {noGivens && (
        <div style={{ fontSize: "0.8rem", color: "#b26a00", marginBottom: "0.5rem" }}>No givens yet.</div>
      )}

      <svg
        width={Math.min(size, 520)}
        viewBox={`0 0 ${size} ${size}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <BoxPlates dims={dims} />

          {Array.from({ length: n * n }, (_, i) => {
            const col = i % n;
            const row = Math.floor(i / n);
            const key = `${col},${row}`;
            return (
              <rect
                key={`cell-${key}`}
                x={cellX(col)}
                y={cellY(row)}
                width={GAP_CELL}
                height={GAP_CELL}
                fill={activeCell === key ? "#bbdefb" : "white"}
                stroke="#3a2430"
                strokeWidth={1.2}
                style={{ cursor: "pointer" }}
                onClick={() => setActiveCell((prev) => (prev === key ? null : key))}
              />
            );
          })}

          {canon.hints.map((rowArr, row) =>
            rowArr.map((val, col) =>
              val > 0 ? (
                <text
                  key={`hint-${row}-${col}`}
                  x={cellCx(col)}
                  y={cellCy(row)}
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

          {/* Gaps: joint plus a click target covering the whole gap. */}
          {Array.from({ length: n }, (_, r) =>
            Array.from({ length: n - 1 }, (_, c) => {
              const { x, y } = rightGapCenter(r, c);
              const bad = conflicts.gaps.has(`r:${r},${c}`);
              return (
                <g key={`r-${r}-${c}`}>
                  {canon.right[r][c] === 1 ? (
                    <JointBar cx={x} cy={y} horizontal color={bad ? RED : undefined} />
                  ) : bad ? (
                    <JointBar cx={x} cy={y} horizontal color={RED} missing />
                  ) : null}
                  <rect
                    x={x - GAP / 2}
                    y={cellY(r)}
                    width={GAP}
                    height={GAP_CELL}
                    fill="transparent"
                    style={{ cursor: "pointer" }}
                    onClick={() => toggleJoint("right", r, c)}
                  />
                </g>
              );
            })
          )}
          {Array.from({ length: n - 1 }, (_, r) =>
            Array.from({ length: n }, (_, c) => {
              const { x, y } = downGapCenter(r, c);
              const bad = conflicts.gaps.has(`d:${r},${c}`);
              return (
                <g key={`d-${r}-${c}`}>
                  {canon.down[r][c] === 1 ? (
                    <JointBar cx={x} cy={y} horizontal={false} color={bad ? RED : undefined} />
                  ) : bad ? (
                    <JointBar cx={x} cy={y} horizontal={false} color={RED} missing />
                  ) : null}
                  <rect
                    x={cellX(c)}
                    y={y - GAP / 2}
                    width={GAP_CELL}
                    height={GAP}
                    fill="transparent"
                    style={{ cursor: "pointer" }}
                    onClick={() => toggleJoint("down", r, c)}
                  />
                </g>
              );
            })
          )}
        </g>
      </svg>
    </div>
  );
}
