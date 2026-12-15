import { useState, useMemo, useCallback, useEffect } from "react";
import { FramedSudokuCanon } from "../types/canon";
import {
  FRAMED_SIZE as N,
  emptyFramedCanon,
  framedCageList,
  framedCages,
  framedSudokuFormatProblems,
  framedSudokuWarnings,
} from "./framedSudokuRules";
import FramedCageLayer from "./FramedCageLayer";

interface FramedSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

type Mode = "digits" | "cages";

const CELL = 44;
const PAD = 12;
const THIN = 1;
const THICK = 3;
// In cage mode, clicks within this distance of a cell edge toggle its cage wall; further
// in select the cell (to type its sum).
const EDGE_HIT = 9;
const RED = "#d32f2f";

const isGrid = (v: unknown, rows: number, cols: number) =>
  Array.isArray(v) && v.length === rows && v.every((r) => Array.isArray(r) && r.length === cols);

function parseCanon(json: string): FramedSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    if (
      isGrid(parsed.hints, N, N) &&
      isGrid(parsed.sums, N, N) &&
      isGrid(parsed.edges?.h, N - 1, N) &&
      isGrid(parsed.edges?.v, N, N - 1)
    ) {
      return parsed as FramedSudokuCanon;
    }
  } catch {}
  return null;
}

// Compact JSON: one array row per line keeps the grids readable.
function formatCanon(canon: FramedSudokuCanon): string {
  const block = (rows: number[][], indent: string) => rows.map((r) => `${indent}${JSON.stringify(r)}`).join(",\n");
  return (
    `{\n  "hints": [\n${block(canon.hints, "    ")}\n  ],\n  "sums": [\n${block(canon.sums, "    ")}\n  ],\n  "edges": {\n` +
    `    "h": [\n${block(canon.edges.h, "      ")}\n    ],\n    "v": [\n${block(canon.edges.v, "      ")}\n    ]\n  }\n}`
  );
}

const chip = (active: boolean): React.CSSProperties => ({
  fontSize: "0.8rem",
  padding: "0.25rem 0.8rem",
  borderRadius: 14,
  border: `1px solid ${active ? "#1976d2" : "#bbb"}`,
  background: active ? "#e3f2fd" : "white",
  color: active ? "#1976d2" : "#333",
  cursor: "pointer",
});

/**
 * Framed sudoku (type 65) editor: the player board's look. *Digits* mode sets givens;
 * *Cages* mode toggles cage walls (click near an edge) and sets sums (click a cell, type
 * the number). Walls edit freely: a dangling wall, a sumless cage or a sum off its
 * cage's first cell is listed and marked, and blocks saving (the API rejects it too).
 */
export default function FramedSudokuEditor({ initialJson, onChange }: FramedSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() => (initialJson.trim() ? initialJson : formatCanon(emptyFramedCanon())));
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [mode, setMode] = useState<Mode>("digits");
  const [activeCell, setActiveCell] = useState<string | null>(null);
  // The sum typed so far into the active cell (cage mode): digits append.
  const [typedSum, setTypedSum] = useState("");
  useEffect(() => setTypedSum(""), [activeCell, mode]);

  const updateJson = useCallback((next: FramedSudokuCanon) => setJsonText(formatCanon(next)), []);

  const setCell = useCallback(
    (field: "hints" | "sums", value: number, close: boolean) => {
      if (!activeCell || !canon) return;
      const [col, row] = activeCell.split(",").map(Number);
      const grid = canon[field].map((r) => [...r]);
      grid[row][col] = value;
      updateJson({ ...canon, [field]: grid });
      if (close) setActiveCell(null);
    },
    [activeCell, canon, updateJson]
  );

  const toggleWall = useCallback(
    (kind: "h" | "v", row: number, col: number) => {
      if (!canon) return;
      const grid = canon.edges[kind].map((r) => [...r]);
      grid[row][col] = grid[row][col] ? 0 : 1;
      updateJson({ ...canon, edges: { ...canon.edges, [kind]: grid } });
    },
    [canon, updateJson]
  );

  useEffect(() => {
    if (!activeCell) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" || e.key === "Enter") {
        setActiveCell(null);
        return;
      }
      const clear = e.key === "Backspace" || e.key === "Delete";
      if (mode === "digits") {
        const digit = parseInt(e.key, 10);
        if (digit >= 1 && digit <= 9) setCell("hints", digit, true);
        else if (clear || e.key === "0") setCell("hints", 0, true);
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        const next = (typedSum + e.key).replace(/^0+/, "").slice(-3);
        setTypedSum(next);
        setCell("sums", next ? parseInt(next, 10) : 0, false);
      } else if (clear) {
        setTypedSum("");
        setCell("sums", 0, false);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, mode, typedSum, setCell]);

  const checks = useMemo(() => {
    if (!canon) return null;
    const cages = framedCageList(canon);
    const cageOf = new Map<string, string[]>();
    for (const cage of cages) for (const key of cage.cells) cageOf.set(key, cage.cells);
    return {
      problems: framedSudokuFormatProblems(canon),
      warnings: framedSudokuWarnings(canon),
      cageOf,
      ids: framedCages(canon.edges),
    };
  }, [canon]);

  if (!canon || !checks) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid framed sudoku JSON (needs hints 9x9, sums 9x9, edges.h 8x9, edges.v 9x8). Fix the textarea below or
          start an empty board.
        </p>
        <div style={{ marginBottom: "1rem" }}>
          <button onClick={() => updateJson(emptyFramedCanon())}>Create empty board</button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const { problems, warnings, cageOf, ids } = checks;
  const problemCells = new Set(problems.flatMap((p) => p.cells));
  const warnCells = new Set(warnings.flatMap((w) => w.cells));
  const size = N * CELL + PAD * 2;

  const onBoardClick = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    const x = p.x - PAD;
    const y = p.y - PAD;
    const col = Math.min(N - 1, Math.max(0, Math.floor(x / CELL)));
    const row = Math.min(N - 1, Math.max(0, Math.floor(y / CELL)));
    if (mode === "cages") {
      const dx = x - col * CELL;
      const dy = y - row * CELL;
      const edges: [number, () => void][] = [];
      if (col > 0) edges.push([dx, () => toggleWall("v", row, col - 1)]);
      if (col < N - 1) edges.push([CELL - dx, () => toggleWall("v", row, col)]);
      if (row > 0) edges.push([dy, () => toggleWall("h", row - 1, col)]);
      if (row < N - 1) edges.push([CELL - dy, () => toggleWall("h", row, col)]);
      const nearest = edges.sort((a, b) => a[0] - b[0])[0];
      if (nearest && nearest[0] <= EDGE_HIT) {
        nearest[1]();
        setActiveCell(null);
        return;
      }
    }
    const key = `${col},${row}`;
    setActiveCell((prev) => (prev === key ? null : key));
  };

  // Grid: thin cell lines, thick 3x3 box lines.
  const lines: JSX.Element[] = [];
  for (let i = 1; i < N; i++) {
    const w = i % 3 === 0 ? THICK - 1 : THIN;
    const color = i % 3 === 0 ? "black" : "#bbb";
    lines.push(<line key={`h${i}`} x1={0} y1={i * CELL} x2={N * CELL} y2={i * CELL} stroke={color} strokeWidth={w} />);
    lines.push(<line key={`v${i}`} x1={i * CELL} y1={0} x2={i * CELL} y2={N * CELL} stroke={color} strokeWidth={w} />);
  }
  // A wall with the same cage on both sides (dangling) draws in red on the cell edge:
  // the cage outline can't show it.
  const dangling: JSX.Element[] = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (r < N - 1 && canon.edges.h[r][c] === 1 && ids[r][c] === ids[r + 1][c]) {
        dangling.push(<line key={`dh${r},${c}`} x1={c * CELL} y1={(r + 1) * CELL} x2={(c + 1) * CELL} y2={(r + 1) * CELL} />);
      }
      if (c < N - 1 && canon.edges.v[r][c] === 1 && ids[r][c] === ids[r][c + 1]) {
        dangling.push(<line key={`dv${r},${c}`} x1={(c + 1) * CELL} y1={r * CELL} x2={(c + 1) * CELL} y2={(r + 1) * CELL} />);
      }
    }
  }

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.5rem" }}>
        <button style={chip(mode === "digits")} onClick={() => setMode("digits")}>Digits</button>
        <button style={chip(mode === "cages")} onClick={() => setMode("cages")}>Cages</button>
      </div>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        {mode === "digits"
          ? "Click a cell then type 1–9 to set a given (Backspace/0 clears)."
          : "Click near the line between two cells to toggle a cage wall. Click a cell and type its cage's sum (Backspace clears); the sum goes on the cage's first cell (top row, leftmost)."}
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p) => <li key={p.message}>{p.message}</li>)}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div style={{ fontSize: "0.8rem", color: "#e69500", marginBottom: "0.5rem" }}>
          <strong>Check for a misread:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {warnings.map((w) => <li key={w.message}>{w.message}</li>)}
          </ul>
        </div>
      )}

      <svg
        width={Math.min(size, 520)}
        viewBox={`0 0 ${size} ${size}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          {Array.from({ length: N * N }, (_, i) => {
            const col = i % N;
            const row = Math.floor(i / N);
            const key = `${col},${row}`;
            const fill = activeCell === key ? "#bbdefb" : problemCells.has(key) ? "#fde0e0" : "white";
            return <rect key={`cell-${key}`} x={col * CELL} y={row * CELL} width={CELL} height={CELL} fill={fill} />;
          })}

          {lines}
          <rect x={0} y={0} width={N * CELL} height={N * CELL} fill="none" stroke="black" strokeWidth={THICK} />
          <FramedCageLayer cell={CELL} sums={canon.sums} cageOf={cageOf} brokenHeads={warnCells} />
          <g stroke={RED} strokeWidth={2} strokeDasharray="4 3">{dangling}</g>

          {canon.hints.map((rowArr, row) =>
            rowArr.map((val, col) =>
              val > 0 ? (
                <text
                  key={`hint-${row}-${col}`}
                  x={col * CELL + CELL / 2}
                  y={row * CELL + CELL / 2 + 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={22}
                  fontWeight="bold"
                  fontFamily="sans-serif"
                  fill={warnCells.has(`${col},${row}`) ? RED : "black"}
                  pointerEvents="none"
                >
                  {val}
                </text>
              ) : null
            )
          )}

          <rect x={0} y={0} width={N * CELL} height={N * CELL} fill="transparent" style={{ cursor: "pointer" }} onClick={onBoardClick} />
        </g>
      </svg>
    </div>
  );
}
