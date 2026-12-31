import { useState, useMemo, useCallback, useEffect } from "react";
import { SukoroCanon } from "../types/canon";
import { SUKORO_CELL, SUKORO_PAD, SukoroGrid, SukoroMark } from "./SukoroBoard";
import { MAX, sukoroFormatProblems, sukoroWarnings } from "./sukoroRules";

interface SukoroEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = SUKORO_CELL;
const PAD = SUKORO_PAD;

function parseCanon(json: string): SukoroCanon | null {
  try {
    const p = JSON.parse(json);
    if (!Array.isArray(p?.cells) || p.cells.length === 0) return null;
    if (!p.cells.every((row: unknown) => Array.isArray(row) && row.length > 0 && row.every((v) => typeof v === "number"))) return null;
    return { cells: p.cells };
  } catch {
    return null;
  }
}

export function createEmptySukoro(rows: number, cols: number): SukoroCanon {
  return { cells: Array.from({ length: rows }, () => Array(cols).fill(0)) };
}

/** A typed given: 1-4, or anything else to clear. */
export function parseGivenInput(input: string): number {
  const n = Number(input.trim());
  return Number.isInteger(n) && n >= 1 && n <= MAX ? n : 0;
}

/** Resize at the bottom / right, keeping the givens that still fit. */
function resize(canon: SukoroCanon, rows: number, cols: number): SukoroCanon {
  return {
    cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => canon.cells[r]?.[c] ?? 0)),
  };
}

export default function SukoroEditor({ initialJson, onChange }: SukoroEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(10);
  const [newCols, setNewCols] = useState(10);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const update = useCallback((next: SukoroCanon) => setJsonText(JSON.stringify(next)), []);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid sukoro JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(createEmptySukoro(newRows, newCols))}>
            Create Empty Board
          </button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const rows = canon.cells.length;
  const cols = canon.cells[0].length;
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;
  const problems = sukoroFormatProblems(canon);
  const warnings = sukoroWarnings(canon);
  const marked = new Set([...problems, ...warnings].filter((p) => p.message !== "No givens").map((p) => `${p.r},${p.c}`));

  const editCell = (r: number, c: number) => {
    const cur = canon.cells[r][c];
    const input = prompt(
      `Given for row ${r + 1}, column ${c + 1}: 1-4, or empty to clear. Current: ${cur === 0 ? "empty" : cur}`
    );
    if (input === null) return;
    const cells = canon.cells.map((row) => [...row]);
    cells[r][c] = parseGivenInput(input);
    update({ cells });
  };

  const sizeButton = (label: string, title: string, r: number, c: number) => (
    <button title={title} disabled={r < 2 || c < 2} onClick={() => update(resize(canon, r, c))}
      style={{ padding: "0.15rem 0.5rem", fontSize: "0.8rem" }}>
      {label}
    </button>
  );

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "0.25rem", alignItems: "center", fontSize: "0.8rem" }}>
          Rows {rows}
          {sizeButton("+", "Add a row at the bottom", rows + 1, cols)}
          {sizeButton("−", "Remove the bottom row", rows - 1, cols)}
          Cols {cols}
          {sizeButton("+", "Add a column at the right", rows, cols + 1)}
          {sizeButton("−", "Remove the right column", rows, cols - 1)}
        </div>
        <div style={{ fontSize: "0.75rem", color: "#666", marginLeft: "auto" }}>
          Click a cell to set its number (1-4), or empty to clear it
        </div>
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p) => (
              <li key={p.message}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div style={{ color: "#a66b00", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Check:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {warnings.map((p) => (
              <li key={p.message}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}

      <svg
        width={Math.min(svgWidth, 720)}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />
          {canon.cells.flatMap((row, r) =>
            row.map((v, c) => v !== 0 && c < cols && <SukoroMark key={`given-${r}-${c}`} r={r} c={c} value={v} given />)
          )}
          <SukoroGrid rows={rows} cols={cols} />
          {[...marked].map((key) => {
            const [r, c] = key.split(",").map(Number);
            return (
              <rect key={`p-${key}`} x={c * CELL + 3} y={r * CELL + 3} width={CELL - 6} height={CELL - 6}
                fill="none" stroke="#c33" strokeWidth={2} strokeDasharray="4 2" pointerEvents="none" />
            );
          })}
          {canon.cells.flatMap((row, r) =>
            Array.from({ length: cols }, (_, c) => (
              <rect key={`click-${r}-${c}`} x={c * CELL} y={r * CELL} width={CELL} height={CELL} fill="transparent"
                style={{ cursor: "pointer" }} onClick={() => editCell(r, c)} />
            ))
          )}
        </g>
      </svg>
    </div>
  );
}
