import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { BalloonBoxCanon } from "../types/canon";
import { BALLOON_BOX_CELL, BALLOON_BOX_PAD, BalloonBoxGrid } from "./BalloonBoxBoard";
import { GREY, balloonBoxFormatProblems, balloonBoxWarnings } from "./balloonBoxRules";

interface BalloonBoxEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = BALLOON_BOX_CELL;
const PAD = BALLOON_BOX_PAD;

type Mode = "grey" | "numbers";

function parseCanon(json: string): BalloonBoxCanon | null {
  try {
    const p = JSON.parse(json);
    if (!Array.isArray(p?.cells) || p.cells.length === 0) return null;
    if (!p.cells.every((row: unknown) => Array.isArray(row) && row.length > 0 && row.every((v) => typeof v === "number"))) return null;
    return { cells: p.cells };
  } catch {
    return null;
  }
}

export function createEmptyBalloonBox(rows: number, cols: number): BalloonBoxCanon {
  return { cells: Array.from({ length: rows }, () => Array(cols).fill(0)) };
}

/** Resize at the bottom / right, keeping the cells that still fit (new cells are white). */
export function resizeBalloonBox(canon: BalloonBoxCanon, rows: number, cols: number): BalloonBoxCanon {
  return { cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => canon.cells[r]?.[c] ?? 0)) };
}

export default function BalloonBoxEditor({ initialJson, onChange }: BalloonBoxEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(10);
  const [newCols, setNewCols] = useState(10);
  const [mode, setMode] = useState<Mode>("grey");
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const update = useCallback((next: BalloonBoxCanon) => setJsonText(JSON.stringify(next)), []);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid balloon-box JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={1} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={1} />
          <button onClick={() => newRows >= 1 && newCols >= 1 && update(createEmptyBalloonBox(newRows, newCols))}>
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
  const problems = balloonBoxFormatProblems(canon);
  const warnings = problems.length > 0 ? [] : balloonBoxWarnings(canon);
  const marked = [...problems, ...warnings].filter((p) => p.r !== undefined && p.c !== undefined);
  // Draw a ragged grid padded with white cells.
  const drawable: BalloonBoxCanon = { cells: canon.cells.map((row) => Array.from({ length: cols }, (_, c) => row[c] ?? 0)) };

  const onClick = (e: React.MouseEvent) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const r = Math.floor((pt.y - PAD) / CELL);
    const c = Math.floor((pt.x - PAD) / CELL);
    if (r < 0 || c < 0 || r >= rows || c >= cols) return;
    const cells = drawable.cells.map((row) => [...row]);
    const cur = cells[r][c];
    if (mode === "grey") {
      cells[r][c] = cur === GREY ? 0 : GREY;
    } else {
      const input = prompt(`Number for row ${r + 1}, column ${c + 1}: a number, or empty to clear. Current: ${cur > 0 ? cur : "none"}`);
      if (input === null) return;
      const n = parseInt(input.trim(), 10);
      cells[r][c] = Number.isInteger(n) && n > 0 ? n : 0;
    }
    update({ cells });
  };

  const sizeButton = (label: string, title: string, r: number, c: number) => (
    <button title={title} disabled={r < 1 || c < 1} onClick={() => update(resizeBalloonBox(canon, r, c))}
      style={{ padding: "0.15rem 0.5rem", fontSize: "0.8rem" }}>
      {label}
    </button>
  );

  const chip = (m: Mode, label: string) => (
    <button onClick={() => setMode(m)}
      style={{
        padding: "0.2rem 0.7rem", fontSize: "0.8rem", borderRadius: 12,
        border: mode === m ? "2px solid #4a90d9" : "1px solid #bbb",
        background: mode === m ? "#e3f2fd" : "white", fontWeight: mode === m ? "bold" : "normal",
      }}>
      {label}
    </button>
  );

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "0.25rem" }}>
          {chip("grey", "Grey")}
          {chip("numbers", "Numbers")}
        </div>
        <div style={{ display: "flex", gap: "0.25rem", alignItems: "center", fontSize: "0.8rem" }}>
          Rows {rows}
          {sizeButton("+", "Add a row at the bottom", rows + 1, cols)}
          {sizeButton("−", "Remove the bottom row", rows - 1, cols)}
          Cols {cols}
          {sizeButton("+", "Add a column at the right", rows, cols + 1)}
          {sizeButton("−", "Remove the right column", rows, cols - 1)}
        </div>
        <div style={{ fontSize: "0.75rem", color: "#666", marginLeft: "auto" }}>
          {mode === "grey" ? "Click a cell to toggle grey / white" : "Click a cell to type its number (empty clears it)"}
        </div>
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p, i) => <li key={`${i}-${p.message}`}>{p.message}</li>)}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div style={{ color: "#a66b00", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Check:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {warnings.map((p, i) => <li key={`${i}-${p.message}`}>{p.message}</li>)}
          </ul>
        </div>
      )}

      <svg
        ref={svgRef}
        width={Math.min(svgWidth, 720)}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white", cursor: "pointer" }}
        onClick={onClick}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />
          <BalloonBoxGrid canon={drawable} />
          {marked.map((p, i) => (
            <rect key={`p-${i}`} x={p.c! * CELL + 3} y={p.r! * CELL + 3} width={CELL - 6} height={CELL - 6}
              fill="none" stroke="#c33" strokeWidth={2} strokeDasharray="4 2" pointerEvents="none" />
          ))}
        </g>
      </svg>
    </div>
  );
}
