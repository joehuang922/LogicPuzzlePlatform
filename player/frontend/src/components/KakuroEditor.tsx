import { useState, useEffect, useRef } from "react";
import { KakuroCell } from "../types/canon";
import { blockKakuroFormatProblems } from "./blockKakuroRules";

interface KakuroEditorProps {
  initialCanon?: string;
  onChange: (json: string) => void;
  /** Block Kakuro (type 62): edit `blocks` too, in a Blocks mode. */
  withBlocks?: boolean;
}

/** A block being edited: its sum is null until typed. */
interface DraftBlock {
  top: number;
  left: number;
  rows: number;
  cols: number;
  sum: number | null;
}

const CELL_SIZE = 40;
const PAD = 16;

function buildDefaultCells(rows: number, cols: number): KakuroCell[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ type: "clue" as const, right: null, down: null }))
  );
}

export default function KakuroEditor({ initialCanon, onChange, withBlocks }: KakuroEditorProps) {
  let initRows = 5, initCols = 5;
  let initCells: KakuroCell[][] | null = null;
  let initBlocks: DraftBlock[] = [];
  if (initialCanon) {
    try {
      const parsed = JSON.parse(initialCanon);
      if (parsed.cells) {
        initCells = parsed.cells;
        initRows = parsed.cells.length;
        initCols = parsed.cells[0].length;
      }
      if (Array.isArray(parsed.blocks)) initBlocks = parsed.blocks;
    } catch { /* ignore */ }
  }

  const [rows, setRows] = useState(initRows);
  const [cols, setCols] = useState(initCols);
  const [cells, setCells] = useState<KakuroCell[][]>(initCells ?? buildDefaultCells(initRows, initCols));
  const [blocks, setBlocks] = useState<DraftBlock[]>(initBlocks);
  const toJson = (cs: KakuroCell[][], bs: DraftBlock[]) =>
    JSON.stringify(withBlocks ? { cells: cs, blocks: bs } : { cells: cs }, null, 2);
  const [jsonText, setJsonText] = useState(toJson(cells, blocks));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [editingClue, setEditingClue] = useState<{ r: number; c: number } | null>(null);
  const [mode, setMode] = useState<"cells" | "blocks">("cells");
  const [selectedBlock, setSelectedBlock] = useState<number | null>(null);
  // A block being dragged out: the cell pressed and the cell under the pointer.
  const [drag, setDrag] = useState<{ r0: number; c0: number; r1: number; c1: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const sumInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setJsonText(toJson(cells, blocks));
    setJsonError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cells, blocks]);

  useEffect(() => {
    if (selectedBlock != null) sumInputRef.current?.focus();
  }, [selectedBlock]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  function handleJsonChange(text: string) {
    setJsonText(text);
    try {
      const parsed = JSON.parse(text);
      if (parsed.cells && Array.isArray(parsed.cells)) {
        setCells(parsed.cells);
        if (withBlocks) setBlocks(Array.isArray(parsed.blocks) ? parsed.blocks : []);
        setRows(parsed.cells.length);
        setCols(parsed.cells[0].length);
        setJsonError(null);
      } else {
        setJsonError("Missing 'cells' array");
      }
    } catch (e: unknown) {
      setJsonError(e instanceof Error ? e.message : "Invalid JSON");
    }
  }

  function resizeGrid(newRows: number, newCols: number) {
    const newCells: KakuroCell[][] = Array.from({ length: newRows }, (_, r) =>
      Array.from({ length: newCols }, (_, c) => {
        if (r < cells.length && c < cells[0].length) return cells[r][c];
        return { type: "clue" as const, right: null, down: null };
      })
    );
    setRows(newRows);
    setCols(newCols);
    setCells(newCells);
    setBlocks((prev) => prev.filter((b) => b.top + b.rows <= newRows && b.left + b.cols <= newCols));
    setSelectedBlock(null);
  }

  // Blocks mode: press and drag across cells to add the block they span; a click on a
  // block's sum cell (bottom-right) selects it, a click elsewhere adds a 1x1 block.
  function cellAt(e: React.PointerEvent): [number, number] | null {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scale = svgWidth / rect.width;
    const c = Math.floor(((e.clientX - rect.left) * scale - PAD) / CELL_SIZE);
    const r = Math.floor(((e.clientY - rect.top) * scale - PAD) / CELL_SIZE);
    return r >= 0 && r < rows && c >= 0 && c < cols ? [r, c] : null;
  }

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (mode !== "blocks") return;
    const cell = cellAt(e);
    if (!cell) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag({ r0: cell[0], c0: cell[1], r1: cell[0], c1: cell[1] });
  }

  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag) return;
    const cell = cellAt(e);
    if (cell && (cell[0] !== drag.r1 || cell[1] !== drag.c1)) setDrag({ ...drag, r1: cell[0], c1: cell[1] });
  }

  function onPointerUp() {
    if (!drag) return;
    const { r0, c0, r1, c1 } = drag;
    setDrag(null);
    if (r0 === r1 && c0 === c1) {
      const hit = blocks.findIndex((b) => b.top + b.rows - 1 === r0 && b.left + b.cols - 1 === c0);
      if (hit >= 0) {
        setSelectedBlock(hit);
        return;
      }
    }
    const block = {
      top: Math.min(r0, r1),
      left: Math.min(c0, c1),
      rows: Math.abs(r1 - r0) + 1,
      cols: Math.abs(c1 - c0) + 1,
      sum: null,
    };
    setBlocks((prev) => [...prev, block]);
    setSelectedBlock(blocks.length);
  }

  function setBlockSum(i: number, value: string) {
    const n = parseInt(value);
    setBlocks((prev) => prev.map((b, j) => (j === i ? { ...b, sum: isNaN(n) ? null : n } : b)));
  }

  function deleteBlock(i: number) {
    setBlocks((prev) => prev.filter((_, j) => j !== i));
    setSelectedBlock(null);
  }

  function handleCellClick(r: number, c: number) {
    const cell = cells[r][c];
    if (cell.type === "empty") {
      // Toggle to clue
      setCells((prev) => {
        const next = prev.map((row) => [...row]);
        next[r][c] = { type: "clue", right: null, down: null };
        return next;
      });
    } else {
      // Toggle to empty
      setCells((prev) => {
        const next = prev.map((row) => [...row]);
        next[r][c] = { type: "empty" };
        return next;
      });
    }
    setEditingClue(null);
  }

  function handleClueRightClick(r: number, c: number, e: React.MouseEvent) {
    e.preventDefault();
    const cell = cells[r][c];
    if (cell.type === "clue") {
      setEditingClue({ r, c });
    }
  }

  function updateClue(r: number, c: number, field: "right" | "down", value: string) {
    setCells((prev) => {
      const next = prev.map((row) => [...row]);
      const cell = next[r][c];
      if (cell.type === "clue") {
        const numVal = value === "" ? null : parseInt(value);
        next[r][c] = { ...cell, [field]: isNaN(numVal as number) ? null : numVal };
      }
      return next;
    });
  }

  const svgWidth = cols * CELL_SIZE + PAD * 2;
  const svgHeight = rows * CELL_SIZE + PAD * 2;
  const problems = withBlocks ? blockKakuroFormatProblems(cells, blocks) : [];
  const badBlocks = new Set(problems.map((p) => p.block));
  const modeButton = (m: "cells" | "blocks", label: string) => (
    <button
      onClick={() => {
        setMode(m);
        setSelectedBlock(null);
        setEditingClue(null);
      }}
      style={{
        padding: "0.25rem 0.6rem",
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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
        <label>
          Rows:{" "}
          <input type="number" onFocus={(e) => e.currentTarget.select()} min={2} max={30} value={rows} onChange={(e) => resizeGrid(Number(e.target.value) || 2, cols)} style={{ width: 50 }} />
        </label>
        <label>
          Cols:{" "}
          <input type="number" onFocus={(e) => e.currentTarget.select()} min={2} max={30} value={cols} onChange={(e) => resizeGrid(rows, Number(e.target.value) || 2)} style={{ width: 50 }} />
        </label>
        {withBlocks && (
          <div style={{ display: "flex", gap: "0.35rem" }}>
            {modeButton("cells", "Cells")}
            {modeButton("blocks", "Blocks")}
          </div>
        )}
        <span style={{ fontSize: "0.8rem", color: "#666" }}>
          {mode === "cells"
            ? "Click: toggle clue/empty. Right-click clue: edit numbers."
            : "Drag across cells to add a block. Click a block's bottom-right cell to edit its sum or delete it."}
        </span>
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p, i) => <li key={i}>{p.text}</li>)}
          </ul>
        </div>
      )}

      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
        <svg
          ref={svgRef}
          width={Math.min(svgWidth, 600)}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          style={{ border: "1px solid #ccc", userSelect: "none", display: "block", touchAction: mode === "blocks" ? "none" : undefined }}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
        >
          {Array.from({ length: rows }, (_, r) =>
            Array.from({ length: cols }, (_, c) => {
              const x = PAD + c * CELL_SIZE;
              const y = PAD + r * CELL_SIZE;
              const cell = cells[r][c];
              const elements: JSX.Element[] = [];

              if (cell.type === "clue") {
                elements.push(
                  <rect key={`bg-${r}-${c}`} x={x} y={y} width={CELL_SIZE} height={CELL_SIZE} fill="#444" />
                );
                elements.push(
                  <line key={`diag-${r}-${c}`} x1={x} y1={y} x2={x + CELL_SIZE} y2={y + CELL_SIZE} stroke="#666" strokeWidth={1} />
                );
                if (cell.right != null) {
                  elements.push(
                    <text key={`r-${r}-${c}`} x={x + CELL_SIZE * 0.72} y={y + CELL_SIZE * 0.35} textAnchor="middle" dominantBaseline="central" fontSize={11} fill="white" pointerEvents="none">{cell.right}</text>
                  );
                }
                if (cell.down != null) {
                  elements.push(
                    <text key={`d-${r}-${c}`} x={x + CELL_SIZE * 0.28} y={y + CELL_SIZE * 0.7} textAnchor="middle" dominantBaseline="central" fontSize={11} fill="white" pointerEvents="none">{cell.down}</text>
                  );
                }
              } else {
                elements.push(
                  <rect key={`bg-${r}-${c}`} x={x} y={y} width={CELL_SIZE} height={CELL_SIZE} fill="#f9f9f9" />
                );
                elements.push(
                  <circle key={`dot-${r}-${c}`} cx={x + CELL_SIZE / 2} cy={y + CELL_SIZE / 2} r={3} fill="#ccc" pointerEvents="none" />
                );
              }

              elements.push(
                <rect
                  key={`click-${r}-${c}`}
                  x={x}
                  y={y}
                  width={CELL_SIZE}
                  height={CELL_SIZE}
                  fill="transparent"
                  style={{ cursor: "pointer" }}
                  onClick={() => mode === "cells" && handleCellClick(r, c)}
                  onContextMenu={(e) => mode === "cells" && handleClueRightClick(r, c, e)}
                />
              );

              return elements;
            })
          ).flat(2)}
          {/* Grid lines */}
          {Array.from({ length: rows + 1 }, (_, r) => (
            <line key={`h-${r}`} x1={PAD} y1={PAD + r * CELL_SIZE} x2={PAD + cols * CELL_SIZE} y2={PAD + r * CELL_SIZE} stroke="#333" strokeWidth={r === 0 || r === rows ? 2 : 0.5} />
          ))}
          {Array.from({ length: cols + 1 }, (_, c) => (
            <line key={`v-${c}`} x1={PAD + c * CELL_SIZE} y1={PAD} x2={PAD + c * CELL_SIZE} y2={PAD + rows * CELL_SIZE} stroke="#333" strokeWidth={c === 0 || c === cols ? 2 : 0.5} />
          ))}
          {/* Blocks: outline and sum; red with a format problem, blue when selected */}
          {blocks.map((b, i) => {
            const color = badBlocks.has(i) ? "#c00" : selectedBlock === i ? "#4a90d9" : "#222";
            const x = PAD + b.left * CELL_SIZE;
            const y = PAD + b.top * CELL_SIZE;
            return (
              <g key={`block-${i}`} pointerEvents="none">
                <rect x={x} y={y} width={b.cols * CELL_SIZE} height={b.rows * CELL_SIZE} fill="none" stroke={color} strokeWidth={selectedBlock === i ? 4 : 3} />
                <text x={x + b.cols * CELL_SIZE - 3} y={y + b.rows * CELL_SIZE - 4} textAnchor="end" fontSize={11} fontWeight="bold" fill={color}>
                  {b.sum ?? "?"}
                </text>
              </g>
            );
          })}
          {drag && (
            <rect
              x={PAD + Math.min(drag.c0, drag.c1) * CELL_SIZE}
              y={PAD + Math.min(drag.r0, drag.r1) * CELL_SIZE}
              width={(Math.abs(drag.c1 - drag.c0) + 1) * CELL_SIZE}
              height={(Math.abs(drag.r1 - drag.r0) + 1) * CELL_SIZE}
              fill="none"
              stroke="#4a90d9"
              strokeWidth={3}
              strokeDasharray="6 4"
              pointerEvents="none"
            />
          )}
        </svg>

        {withBlocks && selectedBlock != null && blocks[selectedBlock] && (
          <div style={{ padding: "0.5rem", border: "1px solid #ccc", borderRadius: 4, background: "#fafafa" }}>
            <div style={{ marginBottom: 8, fontWeight: "bold" }}>
              Block R{blocks[selectedBlock].top + 1}C{blocks[selectedBlock].left + 1}, {blocks[selectedBlock].rows}x
              {blocks[selectedBlock].cols}
            </div>
            <label style={{ display: "block" }}>
              Sum:{" "}
              <input
                ref={sumInputRef}
                type="number"
                onFocus={(e) => e.currentTarget.select()}
                min={1}
                max={45}
                value={blocks[selectedBlock].sum ?? ""}
                onChange={(e) => setBlockSum(selectedBlock, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && setSelectedBlock(null)}
                style={{ width: 50 }}
              />
            </label>
            <button onClick={() => deleteBlock(selectedBlock)} style={{ marginTop: 8, marginRight: 8 }}>Delete block</button>
            <button onClick={() => setSelectedBlock(null)} style={{ marginTop: 8 }}>Close</button>
          </div>
        )}

        {editingClue && cells[editingClue.r][editingClue.c].type === "clue" && (
          <div style={{ padding: "0.5rem", border: "1px solid #ccc", borderRadius: 4, background: "#fafafa" }}>
            <div style={{ marginBottom: 8, fontWeight: "bold" }}>
              Clue at ({editingClue.c}, {editingClue.r})
            </div>
            <label style={{ display: "block", marginBottom: 4 }}>
              Right (→):{" "}
              <input
                type="number" onFocus={(e) => e.currentTarget.select()}
                min={1}
                max={45}
                value={(cells[editingClue.r][editingClue.c] as { type: "clue"; right?: number | null; down?: number | null }).right ?? ""}
                onChange={(e) => updateClue(editingClue.r, editingClue.c, "right", e.target.value)}
                style={{ width: 50 }}
              />
            </label>
            <label style={{ display: "block" }}>
              Down (↓):{" "}
              <input
                type="number" onFocus={(e) => e.currentTarget.select()}
                min={1}
                max={45}
                value={(cells[editingClue.r][editingClue.c] as { type: "clue"; right?: number | null; down?: number | null }).down ?? ""}
                onChange={(e) => updateClue(editingClue.r, editingClue.c, "down", e.target.value)}
                style={{ width: 50 }}
              />
            </label>
            <button
              onClick={() => {
                const { r, c } = editingClue;
                setCells((prev) => {
                  const next = prev.map((row) => [...row]);
                  const cell = next[r][c];
                  if (cell.type === "clue") {
                    next[r][c] = { ...cell, right: cell.down, down: cell.right };
                  }
                  return next;
                });
              }}
              style={{ marginTop: 8, marginRight: 8 }}
            >Swap ↓/→</button>
            <button onClick={() => setEditingClue(null)} style={{ marginTop: 8 }}>Close</button>
          </div>
        )}
      </div>

    </div>
  );
}
