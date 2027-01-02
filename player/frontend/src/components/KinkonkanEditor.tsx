import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { KinkonkanCanon } from "../types/canon";
import { createEmptyCountryRoad, resize as resizeWalls } from "./CountryRoadEditor";
import { KinkonkanGrid, KINKONKAN_CELL, KINKONKAN_PAD, slotPoint } from "./KinkonkanBoard";
import { SIDES, Slot, kinkonkanFormatProblems, kinkonkanWarnings, slotKey, wallsOf } from "./kinkonkanRules";

interface KinkonkanEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = KINKONKAN_CELL;
const PAD = KINKONKAN_PAD;

type Mode = "clues" | "walls";
type Edge = { kind: "h" | "v"; r: number; c: number };

/** Kinkonkan canon JSON, or null when it has no usable walls and clue lists. */
export function parseCanon(json: string): KinkonkanCanon | null {
  try {
    const { grids, clues } = JSON.parse(json) ?? {};
    const strings = (x: unknown) => Array.isArray(x) && x.length > 0 && x.every((v) => typeof v === "string");
    const rows = (x: unknown) => Array.isArray(x) && x.every((row) => Array.isArray(row));
    if (!clues || !SIDES.every((side) => strings(clues[side])) || !rows(grids?.h) || !rows(grids?.v)) return null;
    const { top, right, bottom, left } = clues;
    return { grids: { h: grids.h, v: grids.v }, clues: { top, right, bottom, left } };
  } catch {
    return null;
  }
}

/** An empty board: one room, no clues. */
export function createEmptyKinkonkan(rows: number, cols: number): KinkonkanCanon {
  const none = (n: number) => Array<string>(n).fill("");
  return {
    grids: createEmptyCountryRoad(rows, cols).grids,
    clues: { top: none(cols), right: none(rows), bottom: none(cols), left: none(rows) },
  };
}

/** Resize at the bottom / right. The clues on those sides stay on the border. */
export function resize(canon: KinkonkanCanon, rows: number, cols: number): KinkonkanCanon {
  const fit = (list: string[], n: number) => Array.from({ length: n }, (_, i) => list[i] ?? "");
  const { top, right, bottom, left } = canon.clues;
  return {
    grids: resizeWalls(wallsOf(canon), rows, cols).grids,
    clues: { top: fit(top, cols), right: fit(right, rows), bottom: fit(bottom, cols), left: fit(left, rows) },
  };
}

export default function KinkonkanEditor({ initialJson, onChange }: KinkonkanEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(8);
  const [newCols, setNewCols] = useState(8);
  const [mode, setMode] = useState<Mode>("clues");
  const [hover, setHover] = useState<Edge | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null); // the clue being typed
  const svgRef = useRef<SVGSVGElement>(null);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const rows = canon ? canon.clues.left.length : 0;
  const cols = canon ? canon.clues.top.length : 0;
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const update = useCallback((next: KinkonkanCanon) => setJsonText(JSON.stringify(next)), []);

  const pointAt = (e: React.PointerEvent): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scale = svgWidth / rect.width;
    return [((e.clientX - rect.left) * scale - PAD) / CELL, ((e.clientY - rect.top) * scale - PAD) / CELL];
  };

  // The interior edge nearest the pointer, if close enough.
  const edgeAt = (x: number, y: number): Edge | null => {
    const c = Math.floor(x);
    const r = Math.floor(y);
    const fx = x - c;
    const fy = y - r;
    const cands: [number, Edge][] = [
      [fy, { kind: "h" as const, r: r - 1, c }],
      [1 - fy, { kind: "h" as const, r, c }],
      [fx, { kind: "v" as const, r, c: c - 1 }],
      [1 - fx, { kind: "v" as const, r, c }],
    ].sort((a, b) => (a[0] as number) - (b[0] as number)) as [number, Edge][];
    const [dist, edge] = cands[0];
    if (dist > 0.3) return null;
    if (edge.kind === "h" && (edge.r < 0 || edge.r >= rows - 1 || edge.c < 0 || edge.c >= cols)) return null;
    if (edge.kind === "v" && (edge.c < 0 || edge.c >= cols - 1 || edge.r < 0 || edge.r >= rows)) return null;
    return edge;
  };

  // The clue slot at a point outside the grid.
  const slotAt = (x: number, y: number): Slot | null => {
    const [c, r] = [Math.floor(x), Math.floor(y)];
    if (c >= 0 && c < cols) return r < 0 ? { side: "top", index: c } : r >= rows ? { side: "bottom", index: c } : null;
    if (r < 0 || r >= rows) return null;
    return { side: c < 0 ? "left" : "right", index: r };
  };

  const setClue = ({ side, index }: Slot, text: string) => {
    if (!canon) return;
    const clues = { ...canon.clues, [side]: canon.clues[side].map((old, i) => (i === index ? text : old)) };
    update({ ...canon, clues });
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canon) return;
    const p = pointAt(e);
    if (!p) return;
    const [x, y] = p;
    if (mode === "walls") {
      const edge = edgeAt(x, y);
      if (!edge) return;
      const grids = { h: canon.grids.h.map((row) => [...row]), v: canon.grids.v.map((row) => [...row]) };
      grids[edge.kind][edge.r][edge.c] = grids[edge.kind][edge.r][edge.c] === 1 ? 0 : 1;
      update({ ...canon, grids });
      return;
    }
    setSlot(slotAt(x, y));
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode !== "walls") return;
    const p = pointAt(e);
    setHover(p ? edgeAt(p[0], p[1]) : null);
  };

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid kinkonkan JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(createEmptyKinkonkan(newRows, newCols))}>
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

  const problems = kinkonkanFormatProblems(canon);
  const warnings = kinkonkanWarnings(canon);
  const marked = new Map<string, string>();
  warnings.forEach((p) => p.at.forEach((key) => marked.set(key, "#e69500")));
  problems.forEach((p) => p.at.forEach((key) => marked.set(key, "#c33")));

  const modeButton = (m: Mode, label: string) => (
    <button
      onClick={() => {
        setMode(m);
        setHover(null);
        setSlot(null);
      }}
      style={{
        padding: "0.25rem 0.6rem",
        fontSize: "0.85rem",
        border: "1px solid #4a90d9",
        borderRadius: 4,
        background: mode === m ? "#4a90d9" : "white",
        color: mode === m ? "white" : "#4a90d9",
        cursor: "pointer",
      }}
    >
      {label}
    </button>
  );

  const sizeButton = (label: string, title: string, r: number, c: number) => (
    <button
      title={title}
      disabled={r < 2 || c < 2}
      onClick={() => {
        setSlot(null);
        update(resize(canon, r, c));
      }}
      style={{ padding: "0.15rem 0.5rem", fontSize: "0.8rem" }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: "0.35rem" }}>
          {modeButton("clues", "Clues")}
          {modeButton("walls", "Walls")}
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
          {mode === "walls" ? "Click an edge between two cells to toggle its wall" : "Click beside the border and type the clue, e.g. A2; empty clears it"}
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
        // Keep the focus on the clue box that the press just opened.
        onMouseDown={(e) => !(e.target instanceof HTMLInputElement) && e.preventDefault()}
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <KinkonkanGrid canon={canon} />
          {[...marked].map(([key, color]) => {
            const [side, index] = key.split(":");
            const [cx, cy] = index
              ? slotPoint(rows, cols, { side, index: Number(index) } as Slot, CELL * 0.55)
              : [(Number(key.split(",")[1]) + 0.5) * CELL, (Number(key.split(",")[0]) + 0.5) * CELL];
            return (
              <rect key={`p-${key}`} x={cx - CELL / 2 + 3} y={cy - CELL / 2 + 3} width={CELL - 6} height={CELL - 6}
                fill="none" stroke={color} strokeWidth={2} strokeDasharray="4 2" pointerEvents="none" />
            );
          })}
          {slot && <SlotInput key={slotKey(slot)} point={slotPoint(rows, cols, slot, CELL * 0.55)}
            value={canon.clues[slot.side][slot.index]} onChange={(text) => setClue(slot, text)} onDone={() => setSlot(null)} />}
          {hover && (
            <line
              x1={hover.kind === "h" ? hover.c * CELL : (hover.c + 1) * CELL}
              y1={hover.kind === "h" ? (hover.r + 1) * CELL : hover.r * CELL}
              x2={(hover.c + 1) * CELL}
              y2={(hover.r + 1) * CELL}
              stroke="#4a90d9"
              strokeWidth={5}
              strokeOpacity={0.6}
              pointerEvents="none"
            />
          )}
        </g>
      </svg>
    </div>
  );
}

/** The box a clue is typed in, over its slot. */
function SlotInput({ point: [x, y], value, onChange, onDone }: {
  point: [number, number];
  value: string;
  onChange: (text: string) => void;
  onDone: () => void;
}) {
  return (
    <foreignObject x={x - CELL / 2} y={y - CELL / 2} width={CELL} height={CELL} onPointerDown={(e) => e.stopPropagation()}>
      <input
        autoFocus
        value={value}
        maxLength={3}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => onChange(e.target.value.trim().toUpperCase())}
        onBlur={onDone}
        onKeyDown={(e) => (e.key === "Enter" || e.key === "Escape") && onDone()}
        style={{ width: "100%", height: "100%", boxSizing: "border-box", textAlign: "center", fontSize: 15, padding: 0 }}
      />
    </foreignObject>
  );
}
