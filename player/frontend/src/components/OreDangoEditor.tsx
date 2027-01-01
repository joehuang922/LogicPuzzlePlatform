import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { OreDangoCanon } from "../types/canon";
import { PAD, PITCH, RING_R, centre, rimToRim } from "./OreDangoBoard";
import { Point, cyclePoint, emptyBoard, oreDangoFormatProblems, oreDangoWarnings, resize, toggleLink } from "./oreDangoRules";

interface OreDangoEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const isGrid = (g: unknown) =>
  Array.isArray(g) && g.length > 0 && g.every((row) => Array.isArray(row) && row.every((v) => typeof v === "number"));

function parseCanon(json: string): OreDangoCanon | null {
  try {
    const p = JSON.parse(json);
    if (!isGrid(p?.circles) || !isGrid(p?.clues) || (p.circles[0] as unknown[]).length === 0) return null;
    const links = p.links ?? [];
    if (!Array.isArray(links) || !links.every((l: unknown) => Array.isArray(l) && l.length === 4 && l.every((v) => Number.isInteger(v)))) return null;
    return { circles: p.circles, clues: p.clues, links };
  } catch {
    return null;
  }
}

export default function OreDangoEditor({ initialJson, onChange }: OreDangoEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(7);
  const [newCols, setNewCols] = useState(7);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Point | null>(null);
  const [hover, setHover] = useState<{ from: Point; to: Point } | null>(null);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const update = useCallback((next: OreDangoCanon) => setJsonText(JSON.stringify(next)), []);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid ore dango JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(emptyBoard(newRows, newCols))}>Create Empty Board</button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const rows = canon.circles.length;
  const cols = canon.circles[0].length;
  const svgWidth = cols * PITCH + PAD * 2;
  const svgHeight = rows * PITCH + PAD * 2;
  const problems = oreDangoFormatProblems(canon);
  const warnings = oreDangoWarnings(canon);
  const marked = new Set([...problems, ...warnings].flatMap((p) => p.cells.map(([r, c]) => `${r},${c}`)));
  const onBoard = (r: number, c: number) => r >= 0 && c >= 0 && r < rows && c < cols;

  /** The lattice point under the pointer, or null off the board. */
  const pointAt = (e: React.PointerEvent): Point | null => {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const r = Math.floor((pt.y - PAD) / PITCH);
    const c = Math.floor((pt.x - PAD) / PITCH);
    return onBoard(r, c) ? [r, c] : null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const p = pointAt(e);
    if (!p) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = p;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const from = drag.current;
    if (!from) return;
    const to = pointAt(e);
    setHover(to && (to[0] !== from[0] || to[1] !== from[1]) ? { from, to } : null);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const from = drag.current;
    drag.current = null;
    setHover(null);
    const to = pointAt(e);
    if (!from || !to) return;
    if (from[0] === to[0] && from[1] === to[1]) update(cyclePoint(canon, from[0], from[1]));
    else update(toggleLink(canon, from, to));
  };

  const sizeButton = (label: string, title: string, r: number, c: number) => (
    <button title={title} disabled={r < 2 || c < 2} onClick={() => update(resize(canon, r, c))}
      style={{ padding: "0.15rem 0.5rem", fontSize: "0.8rem" }}>
      {label}
    </button>
  );

  const points: JSX.Element[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const { x, y } = centre(r, c);
      const clue = canon.clues[r]?.[c] ?? -1;
      if (canon.circles[r][c] === 1) {
        points.push(<circle key={`c-${r}-${c}`} cx={x} cy={y} r={RING_R} fill="white" stroke="black" strokeWidth={1.6} />);
      } else {
        points.push(<circle key={`e-${r}-${c}`} cx={x} cy={y} r={2} fill="#bbb" />);
      }
      if (clue >= 0) {
        points.push(
          <text key={`n-${r}-${c}`} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={PITCH * 0.42}
            fontFamily="sans-serif" fill="black">
            {clue}
          </text>
        );
      }
      if (marked.has(`${r},${c}`)) {
        points.push(
          <rect key={`m-${r}-${c}`} x={x - PITCH / 2 + 2} y={y - PITCH / 2 + 2} width={PITCH - 4} height={PITCH - 4}
            fill="none" stroke="#c33" strokeWidth={2} strokeDasharray="4 2" />
        );
      }
    }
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
          Click a point to cycle empty → circle → 0…9 → empty; drag point to point (across, down or 45°) to toggle a line; to bend it, drag to an empty point, then on from there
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
        style={{ border: "1px solid #ccc", userSelect: "none", touchAction: "none", display: "block", background: "white", cursor: "pointer" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; setHover(null); }}
      >
        {canon.links
          .filter((l) => onBoard(l[0], l[1]) && onBoard(l[2], l[3]))
          .map((l, i) => <line key={`l-${i}`} {...rimToRim(l, canon.circles)} stroke="black" strokeWidth={2.6} strokeLinecap="round" />)}
        {hover && (
          <line {...rimToRim([...hover.from, ...hover.to], canon.circles)} stroke="#4a90d9" strokeWidth={2.6} strokeDasharray="5 3" pointerEvents="none" />
        )}
        {points}
      </svg>
    </div>
  );
}
