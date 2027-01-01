import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { MiddleLoopCanon } from "../types/canon";
import { MiddleLoopGrid, MIDDLE_LOOP_CELL, MIDDLE_LOOP_PAD } from "./MiddleLoopBoard";
import { middleLoopFormatProblems, nearestDotPlace, resize, toggleDot } from "./middleLoopRules";

interface MiddleLoopEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = MIDDLE_LOOP_CELL;
const PAD = MIDDLE_LOOP_PAD;

function parseCanon(json: string): MiddleLoopCanon | null {
  try {
    const { width, height, dots } = JSON.parse(json);
    const size = (n: unknown) => Number.isInteger(n) && (n as number) >= 1;
    if (!size(width) || !size(height) || !Array.isArray(dots)) return null;
    if (!dots.every((d) => Number.isInteger(d?.dr) && Number.isInteger(d?.dc))) return null;
    return { width, height, dots };
  } catch {
    return null;
  }
}

export default function MiddleLoopEditor({ initialJson, onChange }: MiddleLoopEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(10);
  const [newCols, setNewCols] = useState(10);
  const svgRef = useRef<SVGSVGElement>(null);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const update = useCallback((next: MiddleLoopCanon) => setJsonText(JSON.stringify(next)), []);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid middle-loop JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update({ width: newCols, height: newRows, dots: [] })}>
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

  const { width, height } = canon;
  const svgWidth = width * CELL + PAD * 2;
  const svgHeight = height * CELL + PAD * 2;
  const problems = middleLoopFormatProblems(canon);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scale = svgWidth / rect.width;
    const x = ((e.clientX - rect.left) * scale - PAD) / CELL;
    const y = ((e.clientY - rect.top) * scale - PAD) / CELL;
    const place = nearestDotPlace(width, height, x, y);
    if (place) update(toggleDot(canon, place));
  };

  const sizeButton = (label: string, title: string, rows: number, cols: number) => (
    <button
      title={title}
      disabled={rows < 2 || cols < 2}
      onClick={() => update(resize(canon, cols, rows))}
      style={{ padding: "0.15rem 0.5rem", fontSize: "0.8rem" }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "0.25rem", alignItems: "center", fontSize: "0.8rem" }}>
          Rows {height}
          {sizeButton("+", "Add a row at the bottom", height + 1, width)}
          {sizeButton("−", "Remove the bottom row", height - 1, width)}
          Cols {width}
          {sizeButton("+", "Add a column at the right", height, width + 1)}
          {sizeButton("−", "Remove the right column", height, width - 1)}
        </div>
        <div style={{ fontSize: "0.75rem", color: "#666", marginLeft: "auto" }}>
          Click a cell&apos;s center or the line between two cells to add or remove a dot
        </div>
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p, i) => (
              <li key={i}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}
      {canon.dots.length === 0 && (
        <div style={{ color: "#a66b00", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Check:</strong> the board has no dots
        </div>
      )}

      <svg
        ref={svgRef}
        width={Math.min(svgWidth, 720)}
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ border: "1px solid #ccc", userSelect: "none", touchAction: "none", display: "block", background: "white", cursor: "pointer" }}
        onPointerDown={onPointerDown}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <MiddleLoopGrid canon={canon} />
          {problems.map((p, i) => (
            <circle key={`p-${i}`} cx={(p.dc / 2) * CELL} cy={(p.dr / 2) * CELL} r={CELL * 0.3}
              fill="none" stroke="#c33" strokeWidth={2} strokeDasharray="4 2" pointerEvents="none" />
          ))}
        </g>
      </svg>
    </div>
  );
}
