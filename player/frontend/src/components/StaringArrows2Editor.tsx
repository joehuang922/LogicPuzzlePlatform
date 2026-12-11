import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { StaringArrows2Canon } from "../types/canon";
import { STARING_ARROWS_2_CELL, STARING_ARROWS_2_PAD, StaringArrows2Grid } from "./StaringArrows2Board";
import {
  createEmptyStaringArrows2,
  cycleEditorCell,
  dims,
  resizeStaringArrows2,
  staringArrows2FormatProblems,
  staringArrows2Warnings,
} from "./staringArrows2Rules";

interface StaringArrows2EditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = STARING_ARROWS_2_CELL;
const PAD = STARING_ARROWS_2_PAD;

function parseCanon(json: string): StaringArrows2Canon | null {
  try {
    const cells = JSON.parse(json)?.cells;
    if (!Array.isArray(cells) || cells.length === 0 || !Array.isArray(cells[0]) || cells[0].length === 0) return null;
    if (!cells.every((row: unknown) => Array.isArray(row) && row.every((v) => typeof v === "number"))) return null;
    return { cells };
  } catch {
    return null;
  }
}

export default function StaringArrows2Editor({ initialJson, onChange }: StaringArrows2EditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(6);
  const [newCols, setNewCols] = useState(6);
  const [hover, setHover] = useState<[number, number] | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const { rows, cols } = canon ? dims(canon) : { rows: 0, cols: 0 };
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const update = useCallback((next: StaringArrows2Canon) => setJsonText(JSON.stringify(next)), []);

  const cellAt = (e: React.PointerEvent): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scale = svgWidth / rect.width;
    const c = Math.floor(((e.clientX - rect.left) * scale - PAD) / CELL);
    const r = Math.floor(((e.clientY - rect.top) * scale - PAD) / CELL);
    return r >= 0 && r < rows && c >= 0 && c < cols ? [r, c] : null;
  };

  // Click cycles a cell: white -> black -> 0 -> 1 -> 2 -> 3 -> 4 -> white (right-click back).
  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canon) return;
    const cell = cellAt(e);
    if (!cell) return;
    const [r, c] = cell;
    if (canon.cells[r]?.[c] === undefined) return;
    const cells = canon.cells.map((row) => [...row]);
    cells[r][c] = cycleEditorCell(cells[r][c], e.button === 2 ? -1 : 1);
    update({ cells });
  };

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid staring arrows 2 JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(createEmptyStaringArrows2(newRows, newCols))}>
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

  const problems = staringArrows2FormatProblems(canon);
  const warnings = staringArrows2Warnings(canon);
  const marked = new Map<string, string>();
  problems.forEach((p) => p.cell && marked.set(p.cell.join(","), "#c33"));

  const sizeButton = (label: string, title: string, r: number, c: number) => (
    <button
      title={title}
      disabled={r < 2 || c < 2}
      onClick={() => update(resizeStaringArrows2(canon, r, c))}
      style={{ padding: "0.15rem 0.5rem", fontSize: "0.8rem" }}
    >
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
          Click a cell: white → black → 0 → 1 → 2 → 3 → 4 → white (right-click back)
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
        ref={svgRef}
        width={Math.min(svgWidth, 720)}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ border: "1px solid #ccc", userSelect: "none", touchAction: "none", display: "block", background: "white", cursor: "pointer" }}
        onPointerDown={onPointerDown}
        onPointerMove={(e) => setHover(cellAt(e))}
        onPointerLeave={() => setHover(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <StaringArrows2Grid canon={canon} grid={null} markedCells={marked} />
          {hover && (
            <rect x={hover[1] * CELL} y={hover[0] * CELL} width={CELL} height={CELL} fill="#4a90d9" fillOpacity={0.25}
              pointerEvents="none" />
          )}
        </g>
      </svg>
    </div>
  );
}
