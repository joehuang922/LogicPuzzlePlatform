import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { IcebarnCanon, IcebarnOpening } from "../types/canon";
import { IcebarnArrows, IcebarnGrid, ICEBARN_CELL, ICEBARN_PAD } from "./IcebarnBoard";
import { SIDES, icebarnFormatProblems, icebarnWarnings } from "./icebarnRules";

interface IcebarnEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = ICEBARN_CELL;
const PAD = ICEBARN_PAD;

type Mode = "ice" | "arrows" | "in" | "out";
const HINTS: Record<Mode, string> = {
  ice: "Click a cell to toggle its ice",
  arrows: "Click between two cells to cycle the arrow there: none, right / down, left / up (right-click backwards)",
  in: "Click at the border to put IN there",
  out: "Click at the border to put OUT there",
};
type Edge = { kind: "h" | "v"; r: number; c: number };

/** Icebarn canon JSON, or null when it can't be drawn. */
function parseCanon(json: string): IcebarnCanon | null {
  try {
    const { cells, arrows, in: entry, out } = JSON.parse(json);
    const isGrid = (g: unknown) => Array.isArray(g) && g.every((row) => Array.isArray(row) && row.every((x) => typeof x === "number"));
    const isOpening = (o: IcebarnOpening | undefined) => !!o && SIDES.includes(o.side) && Number.isInteger(o.index) && o.index >= 0;
    if (!isGrid(cells) || cells.length === 0 || cells[0].length === 0) return null;
    if (!isGrid(arrows?.h) || !isGrid(arrows?.v) || !isOpening(entry) || !isOpening(out)) return null;
    return { cells, arrows: { h: arrows.h, v: arrows.v }, in: entry, out };
  } catch {
    return null;
  }
}

/** Resize at the bottom / right. A tag on a removed row or column moves to the last one left. */
function resize(canon: IcebarnCanon, rows: number, cols: number): IcebarnCanon {
  const fit = (g: number[][], h: number, w: number) =>
    Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => g[r]?.[c] ?? 0));
  const move = ({ side, index }: IcebarnOpening): IcebarnOpening => ({
    side,
    index: Math.min(index, (side === "top" || side === "bottom" ? cols : rows) - 1),
  });
  return {
    cells: fit(canon.cells, rows, cols),
    arrows: { h: fit(canon.arrows.h, rows, cols - 1), v: fit(canon.arrows.v, rows - 1, cols) },
    in: move(canon.in),
    out: move(canon.out),
  };
}

function emptyBoard(rows: number, cols: number): IcebarnCanon {
  const none = { cells: [[0]], arrows: { h: [], v: [] } };
  return resize({ ...none, in: { side: "top", index: 0 }, out: { side: "bottom", index: cols - 1 } }, rows, cols);
}

export default function IcebarnEditor({ initialJson, onChange }: IcebarnEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(10);
  const [newCols, setNewCols] = useState(10);
  const [mode, setMode] = useState<Mode>("ice");
  const [hover, setHover] = useState<Edge | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const rows = canon ? canon.cells.length : 0;
  const cols = canon ? canon.cells[0].length : 0;
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const update = useCallback((next: IcebarnCanon) => setJsonText(JSON.stringify(next)), []);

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

  // The border place nearest the pointer, if close enough.
  const openingAt = (x: number, y: number): IcebarnOpening | null => {
    const places = [
      { side: "top" as const, far: Math.abs(y), along: x, size: cols },
      { side: "right" as const, far: Math.abs(cols - x), along: y, size: rows },
      { side: "bottom" as const, far: Math.abs(rows - y), along: x, size: cols },
      { side: "left" as const, far: Math.abs(x), along: y, size: rows },
    ].filter(({ far, along, size }) => far <= 1.1 && along >= 0 && along < size);
    places.sort((a, b) => a.far - b.far);
    return places.length > 0 ? { side: places[0].side, index: Math.floor(places[0].along) } : null;
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canon) return;
    const p = pointAt(e);
    if (!p) return;
    const [x, y] = p;
    const back = e.button === 2;
    if (mode === "arrows") {
      const edge = edgeAt(x, y);
      if (!edge) return;
      const arrows = { h: canon.arrows.h.map((row) => [...row]), v: canon.arrows.v.map((row) => [...row]) };
      const row = arrows[edge.kind][edge.r];
      if (!row) return;
      row[edge.c] = ((row[edge.c] ?? 0) + (back ? 2 : 1)) % 3;
      update({ ...canon, arrows });
      return;
    }
    if (mode !== "ice") {
      const opening = openingAt(x, y);
      if (opening) update({ ...canon, [mode]: opening });
      return;
    }
    const c = Math.floor(x);
    const r = Math.floor(y);
    if (canon.cells[r]?.[c] === undefined) return;
    const cells = canon.cells.map((row) => [...row]);
    cells[r][c] = cells[r][c] === 1 ? 0 : 1;
    update({ ...canon, cells });
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (mode !== "arrows") return;
    const p = pointAt(e);
    setHover(p ? edgeAt(p[0], p[1]) : null);
  };

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid icebarn JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(emptyBoard(newRows, newCols))}>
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

  const problems = icebarnFormatProblems(canon);
  const warnings = icebarnWarnings(canon);
  const marked = new Map<string, string>();
  warnings.forEach((p) => marked.set(`${p.r},${p.c}`, "#e69500"));
  problems.forEach((p) => marked.set(`${p.r},${p.c}`, "#c33"));

  const modeButton = (m: Mode, label: string) => (
    <button
      onClick={() => {
        setMode(m);
        setHover(null);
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
          {modeButton("ice", "Ice")}
          {modeButton("arrows", "Arrows")}
          {modeButton("in", "IN")}
          {modeButton("out", "OUT")}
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
          {HINTS[mode]}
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
        onPointerMove={onPointerMove}
        onPointerLeave={() => setHover(null)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <IcebarnGrid canon={canon} />
          <IcebarnArrows canon={canon} />
          {[...marked].map(([key, color]) => {
            const [r, c] = key.split(",").map(Number);
            return (
              <rect key={`p-${key}`} x={c * CELL + 3} y={r * CELL + 3} width={CELL - 6} height={CELL - 6}
                fill="none" stroke={color} strokeWidth={2} strokeDasharray="4 2" pointerEvents="none" />
            );
          })}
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
