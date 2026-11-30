import { useState, useMemo, useCallback, useEffect } from "react";
import { ChainBlockCanon } from "../types/canon";
import { CHAIN_BLOCK_CELL, CHAIN_BLOCK_PAD, ChainBlockClues, clueLabel } from "./ChainBlockBoard";
import { QUESTION, chainBlockFormatProblems, chainBlockWarnings } from "./chainBlockRules";

interface ChainBlockEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = CHAIN_BLOCK_CELL;
const PAD = CHAIN_BLOCK_PAD;

function parseCanon(json: string): ChainBlockCanon | null {
  try {
    const p = JSON.parse(json);
    if (!Array.isArray(p?.cells) || p.cells.length === 0) return null;
    if (!p.cells.every((row: unknown) => Array.isArray(row) && row.length > 0 && row.every((v) => typeof v === "number"))) return null;
    return { cells: p.cells };
  } catch {
    return null;
  }
}

export function createEmptyChainBlock(rows: number, cols: number): ChainBlockCanon {
  return { cells: Array.from({ length: rows }, () => Array(cols).fill(0)) };
}

/** A typed clue: "?" for a question mark, a positive number, or anything else to clear. */
export function parseClueInput(input: string): number {
  const t = input.trim();
  if (t === "?" || t === "？") return QUESTION;
  const n = parseInt(t, 10);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** Resize at the bottom / right, keeping the clues that still fit. */
function resize(canon: ChainBlockCanon, rows: number, cols: number): ChainBlockCanon {
  return {
    cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => canon.cells[r]?.[c] ?? 0)),
  };
}

export default function ChainBlockEditor({ initialJson, onChange }: ChainBlockEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(10);
  const [newCols, setNewCols] = useState(10);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const update = useCallback((next: ChainBlockCanon) => setJsonText(JSON.stringify(next)), []);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid chain block JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(createEmptyChainBlock(newRows, newCols))}>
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
  const problems = chainBlockFormatProblems(canon);
  const warnings = chainBlockWarnings(canon);
  const marked = new Set([...problems, ...warnings].filter((p) => p.message !== "No clues").map((p) => `${p.r},${p.c}`));

  const editCell = (r: number, c: number) => {
    const cur = canon.cells[r][c];
    const input = prompt(
      `Clue for row ${r + 1}, column ${c + 1}: a number, ? for a question mark, or empty to clear. Current: ${cur === 0 ? "empty" : clueLabel(cur)}`
    );
    if (input === null) return;
    const cells = canon.cells.map((row) => [...row]);
    cells[r][c] = parseClueInput(input);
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
          Click a cell to set its clue: a number, ?, or empty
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
          <ChainBlockClues canon={{ cells: canon.cells.map((row) => Array.from({ length: cols }, (_, c) => row[c] ?? 0)) }} />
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
