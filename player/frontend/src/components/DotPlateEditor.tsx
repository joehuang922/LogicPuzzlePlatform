import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { DotPlateCanon } from "../types/canon";
import { DOT_PLATE_CELL, DOT_PLATE_PAD, DotPlateGrid, EdgeRef, edgeAt } from "./DotPlateBoard";
import { createEmptyDotPlate, dims, dotPlateFormatProblems, dotPlateWarnings } from "./dotPlateRules";

interface DotPlateEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = DOT_PLATE_CELL;
const PAD = DOT_PLATE_PAD;
const POINT_RADIUS = 0.25;

type Target = { point: [number, number] } | { edge: EdgeRef };

function parseCanon(json: string): DotPlateCanon | null {
  try {
    const parsed = JSON.parse(json);
    const dots = parsed?.dots;
    if (!Array.isArray(dots) || dots.length === 0 || !Array.isArray(dots[0]) || dots[0].length === 0) return null;
    if (!dots.every((row: unknown) => Array.isArray(row) && row.every((v) => typeof v === "number"))) return null;
    const { h, v } = parsed.grids ?? {};
    const grid = (g: unknown) => Array.isArray(g) && g.every((row) => Array.isArray(row));
    if (!grid(h) || !grid(v)) return null;
    return { dots, grids: { h, v } };
  } catch {
    return null;
  }
}

/** Resize at the bottom / right, keeping the dots and given lines that still fit. */
export function resizeDotPlate(canon: DotPlateCanon, rows: number, cols: number): DotPlateCanon {
  const next = createEmptyDotPlate(rows, cols);
  next.dots = next.dots.map((row, r) => row.map((_, c) => canon.dots[r]?.[c] ?? 0));
  next.grids.h = next.grids.h.map((row, r) => row.map((_, c) => canon.grids.h[r]?.[c] ?? 0));
  next.grids.v = next.grids.v.map((row, r) => row.map((_, c) => canon.grids.v[r]?.[c] ?? 0));
  return next;
}

export default function DotPlateEditor({ initialJson, onChange }: DotPlateEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(6);
  const [newCols, setNewCols] = useState(6);
  const [hover, setHover] = useState<Target | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const { rows, cols } = canon ? dims(canon) : { rows: 0, cols: 0 };
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const update = useCallback((next: DotPlateCanon) => setJsonText(JSON.stringify(next)), []);

  // The grid point under the pointer if it's close, else the nearest interior edge.
  const targetAt = (e: React.PointerEvent): Target | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scale = svgWidth / rect.width;
    const x = ((e.clientX - rect.left) * scale - PAD) / CELL;
    const y = ((e.clientY - rect.top) * scale - PAD) / CELL;
    const pr = Math.round(y);
    const pc = Math.round(x);
    if (pr >= 0 && pr <= rows && pc >= 0 && pc <= cols && Math.hypot(x - pc, y - pr) <= POINT_RADIUS) {
      return { point: [pr, pc] };
    }
    const edge = edgeAt(rows, cols, x, y);
    return edge ? { edge } : null;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canon) return;
    const t = targetAt(e);
    if (!t) return;
    if ("point" in t) {
      const [r, c] = t.point;
      const dots = canon.dots.map((row) => [...row]);
      dots[r][c] = dots[r][c] === 1 ? 0 : 1;
      update({ ...canon, dots });
    } else {
      const { kind, r, c } = t.edge;
      const grids = { h: canon.grids.h.map((row) => [...row]), v: canon.grids.v.map((row) => [...row]) };
      if (grids[kind][r]?.[c] === undefined) return;
      grids[kind][r][c] = grids[kind][r][c] === 1 ? 0 : 1;
      update({ ...canon, grids });
    }
  };

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid dot plate JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(createEmptyDotPlate(newRows, newCols))}>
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

  const problems = dotPlateFormatProblems(canon);
  const warnings = dotPlateWarnings(canon);
  const marked = new Map<string, string>();
  problems.forEach((p) => p.point && marked.set(p.point.join(","), "#c33"));

  const sizeButton = (label: string, title: string, r: number, c: number) => (
    <button
      title={title}
      disabled={r < 2 || c < 2}
      onClick={() => update(resizeDotPlate(canon, r, c))}
      style={{ padding: "0.15rem 0.5rem", fontSize: "0.8rem" }}
    >
      {label}
    </button>
  );

  let hoverEl: JSX.Element | null = null;
  if (hover && "point" in hover) {
    hoverEl = <circle cx={hover.point[1] * CELL} cy={hover.point[0] * CELL} r={CELL * 0.2} fill="#4a90d9" fillOpacity={0.4} />;
  } else if (hover) {
    const { kind, r, c } = hover.edge;
    hoverEl = (
      <line
        x1={kind === "h" ? c * CELL : (c + 1) * CELL}
        y1={kind === "h" ? (r + 1) * CELL : r * CELL}
        x2={(c + 1) * CELL}
        y2={(r + 1) * CELL}
        stroke="#4a90d9"
        strokeWidth={5}
        strokeOpacity={0.6}
      />
    );
  }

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
          Click a grid point to toggle a dot, an edge to toggle a given line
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
        onPointerMove={(e) => setHover(targetAt(e))}
        onPointerLeave={() => setHover(null)}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <DotPlateGrid canon={canon} edges={null} markedPoints={marked} />
          <g pointerEvents="none">{hoverEl}</g>
        </g>
      </svg>
    </div>
  );
}
