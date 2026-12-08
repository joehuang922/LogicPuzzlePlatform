import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { NikuzukeCanon } from "../types/canon";
import { NIKUZUKE_CELL, NIKUZUKE_PAD, NikuzukeClues, NikuzukeGrid, NikuzukeSkeletons } from "./NikuzukeBoard";
import { Cell, isStep, nikuzukeFormatProblems, nikuzukeWarnings, segmentsOf, segmentsToPaths, toggleSegment } from "./nikuzukeRules";

interface NikuzukeEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = NIKUZUKE_CELL;
const PAD = NIKUZUKE_PAD;
/** A drag enters a cell only this close to its centre (fraction of a cell), so a diagonal move through a corner reaches the diagonal cell. */
const ENTER_RADIUS = 0.36;

function isPoint(p: unknown): p is [number, number] {
  return Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === "number");
}

function parseCanon(json: string): NikuzukeCanon | null {
  try {
    const p = JSON.parse(json);
    if (!Array.isArray(p?.cells) || p.cells.length === 0) return null;
    if (!p.cells.every((row: unknown) => Array.isArray(row) && row.length > 0 && row.every((v) => typeof v === "number"))) return null;
    const skeletons = p.skeletons ?? [];
    if (!Array.isArray(skeletons) || !skeletons.every((path: unknown) => Array.isArray(path) && path.every(isPoint))) return null;
    return { cells: p.cells, skeletons };
  } catch {
    return null;
  }
}

export function createEmptyNikuzuke(rows: number, cols: number): NikuzukeCanon {
  return { cells: Array.from({ length: rows }, () => Array(cols).fill(0)), skeletons: [] };
}

/** Resize at the bottom / right, keeping the clues and segments that still fit. */
export function resizeNikuzuke(canon: NikuzukeCanon, rows: number, cols: number): NikuzukeCanon {
  const inside = ([r, c]: Cell) => r < rows && c < cols;
  return {
    cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => canon.cells[r]?.[c] ?? 0)),
    skeletons: segmentsToPaths(segmentsOf(canon).filter(([a, b]) => inside(a) && inside(b))),
  };
}

export default function NikuzukeEditor({ initialJson, onChange }: NikuzukeEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(8);
  const [newCols, setNewCols] = useState(8);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ last: Cell; moved: boolean } | null>(null);
  const [cursor, setCursor] = useState<Cell | null>(null);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const update = useCallback((next: NikuzukeCanon) => setJsonText(JSON.stringify(next)), []);

  if (!canon) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>Invalid nikuzuke JSON. Fix the textarea or create a new board.</p>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "1rem" }}>
          <label style={{ fontSize: "0.85rem" }}>Rows:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newRows} onChange={(e) => setNewRows(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <label style={{ fontSize: "0.85rem" }}>Cols:</label>
          <input type="number" onFocus={(e) => e.currentTarget.select()} value={newCols} onChange={(e) => setNewCols(Number(e.target.value))} style={{ width: 50 }} min={2} />
          <button onClick={() => newRows >= 2 && newCols >= 2 && update(createEmptyNikuzuke(newRows, newCols))}>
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
  const problems = nikuzukeFormatProblems(canon);
  const warnings = nikuzukeWarnings(canon);
  const marked = new Set([...problems, ...warnings].flatMap((p) => p.cells.map(([r, c]) => `${r},${c}`)));
  // Draw only well-formed paths (a jump or off-board point would draw a wild line).
  const drawable: NikuzukeCanon = { ...canon, skeletons: segmentsToPaths(segmentsOf(canon)) };

  /** The pointer's board position in cells (fractional), or null off the svg. */
  const boardPos = (e: React.PointerEvent): [number, number] | null => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [(pt.y - PAD) / CELL, (pt.x - PAD) / CELL];
  };

  /** The cell whose centre the pointer is near, or null between centres. */
  const nearCell = (pos: [number, number] | null, radius: number): Cell | null => {
    if (!pos) return null;
    const r = Math.floor(pos[0]);
    const c = Math.floor(pos[1]);
    if (r < 0 || c < 0 || r >= rows || c >= cols) return null;
    return Math.hypot(pos[0] - r - 0.5, pos[1] - c - 0.5) <= radius ? [r, c] : null;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const cell = nearCell(boardPos(e), 1);
    if (!cell) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { last: cell, moved: false };
    setCursor(cell);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const cell = nearCell(boardPos(e), ENTER_RADIUS);
    if (!cell || (cell[0] === d.last[0] && cell[1] === d.last[1])) return;
    if (!isStep(d.last, cell)) return;
    update(toggleSegment(canon, d.last, cell));
    drag.current = { last: cell, moved: true };
    setCursor(cell);
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    setCursor(null);
    if (!d || d.moved) return;
    const [r, c] = d.last;
    const cur = canon.cells[r][c];
    const input = prompt(`Clue for row ${r + 1}, column ${c + 1}: a number, or empty to clear. Current: ${cur === 0 ? "empty" : cur}`);
    if (input === null) return;
    const n = parseInt(input.trim(), 10);
    const cells = canon.cells.map((row) => [...row]);
    cells[r][c] = Number.isInteger(n) && n > 0 ? n : 0;
    update({ ...canon, cells });
  };

  const sizeButton = (label: string, title: string, r: number, c: number) => (
    <button title={title} disabled={r < 2 || c < 2} onClick={() => update(resizeNikuzuke(canon, r, c))}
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
          Click a cell to set its clue; drag from centre to centre (8 directions) to toggle a skeleton segment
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
        onPointerCancel={() => { drag.current = null; setCursor(null); }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="white" />
          {cursor && (
            <rect x={cursor[1] * CELL} y={cursor[0] * CELL} width={CELL} height={CELL} fill="#dbe9fa" pointerEvents="none" />
          )}
          <NikuzukeSkeletons canon={drawable} />
          <NikuzukeGrid rows={rows} cols={cols} />
          <NikuzukeClues canon={{ ...canon, cells: canon.cells.map((row) => Array.from({ length: cols }, (_, c) => row[c] ?? 0)) }} />
          {[...marked].map((key) => {
            const [r, c] = key.split(",").map(Number);
            return (
              <rect key={`p-${key}`} x={c * CELL + 3} y={r * CELL + 3} width={CELL - 6} height={CELL - 6}
                fill="none" stroke="#c33" strokeWidth={2} strokeDasharray="4 2" pointerEvents="none" />
            );
          })}
        </g>
      </svg>
    </div>
  );
}
