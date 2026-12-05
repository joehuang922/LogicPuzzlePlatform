import { useState, useMemo, useCallback, useEffect } from "react";
import { ZigzagSudokuCanon } from "../types/canon";
import {
  ZIGZAG_SIZE as N,
  zigzagRepeatedGivens,
  zigzagRoomSizes,
  zigzagRooms,
  zigzagSudokuFormatProblems,
} from "./zigzagSudokuRules";

interface ZigzagSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const CELL = 44;
const PAD = 12;
const THIN = 1;
const THICK = 3;
// Clicks within this distance of a cell edge toggle its wall; further in select the cell.
const EDGE_HIT = 9;
const RED = "#d32f2f";

const isGrid = (v: unknown, rows: number, cols: number) =>
  Array.isArray(v) && v.length === rows && v.every((r) => Array.isArray(r) && r.length === cols);

function parseCanon(json: string): ZigzagSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    if (isGrid(parsed.hints, N, N) && isGrid(parsed.edges?.h, N - 1, N) && isGrid(parsed.edges?.v, N, N - 1)) {
      return parsed as ZigzagSudokuCanon;
    }
  } catch {}
  return null;
}

/** An empty board laid out as plain 3x3 boxes: a valid start to reshape. */
function emptyCanon(): ZigzagSudokuCanon {
  return {
    hints: Array.from({ length: N }, () => Array(N).fill(0)),
    edges: {
      h: Array.from({ length: N - 1 }, (_, r) => Array(N).fill(r % 3 === 2 ? 1 : 0)),
      v: Array.from({ length: N }, () => Array.from({ length: N - 1 }, (_, c) => (c % 3 === 2 ? 1 : 0))),
    },
  };
}

// Compact JSON: one array row per line keeps the grids readable.
function formatCanon(canon: ZigzagSudokuCanon): string {
  const block = (rows: number[][], indent: string) => rows.map((r) => `${indent}${JSON.stringify(r)}`).join(",\n");
  return (
    `{\n  "hints": [\n${block(canon.hints, "    ")}\n  ],\n  "edges": {\n` +
    `    "h": [\n${block(canon.edges.h, "      ")}\n    ],\n    "v": [\n${block(canon.edges.v, "      ")}\n    ]\n  }\n}`
  );
}

export default function ZigzagSudokuEditor({ initialJson, onChange }: ZigzagSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() => (initialJson.trim() ? initialJson : formatCanon(emptyCanon())));
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [activeCell, setActiveCell] = useState<string | null>(null);

  const updateJson = useCallback((next: ZigzagSudokuCanon) => setJsonText(formatCanon(next)), []);

  const setHint = useCallback(
    (digit: number) => {
      if (!activeCell || !canon) return;
      const [col, row] = activeCell.split(",").map(Number);
      const hints = canon.hints.map((r) => [...r]);
      hints[row][col] = digit;
      updateJson({ ...canon, hints });
      setActiveCell(null);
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
      const digit = parseInt(e.key, 10);
      if (digit >= 1 && digit <= 9) setHint(digit);
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") setHint(0);
      else if (e.key === "Escape") setActiveCell(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, setHint]);

  const checks = useMemo(() => {
    if (!canon) return null;
    const room = zigzagRooms(canon.edges);
    return {
      problems: zigzagSudokuFormatProblems(canon),
      repeated: zigzagRepeatedGivens(canon),
      sizes: zigzagRoomSizes(room),
    };
  }, [canon]);

  if (!canon || !checks) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid zigzag sudoku JSON (needs hints 9x9, edges.h 8x9, edges.v 9x8). Fix the textarea below or start an
          empty board.
        </p>
        <div style={{ marginBottom: "1rem" }}>
          <button onClick={() => updateJson(emptyCanon())}>Create empty board</button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const { problems, repeated, sizes } = checks;
  const problemCells = new Set(problems.flatMap((p) => p.cells));
  const size = N * CELL + PAD * 2;

  // A click near an inner edge toggles that wall; elsewhere it selects the cell.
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
    const key = `${col},${row}`;
    setActiveCell((prev) => (prev === key ? null : key));
  };

  const lines: JSX.Element[] = [];
  const walls: JSX.Element[] = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (r < N - 1) {
        const wall = canon.edges.h[r][c] === 1;
        (wall ? walls : lines).push(
          <line key={`h-${r}-${c}`} x1={c * CELL} y1={(r + 1) * CELL} x2={(c + 1) * CELL} y2={(r + 1) * CELL}
            stroke={wall ? "black" : "#bbb"} strokeWidth={wall ? THICK : THIN} strokeLinecap="square" />
        );
      }
      if (c < N - 1) {
        const wall = canon.edges.v[r][c] === 1;
        (wall ? walls : lines).push(
          <line key={`v-${r}-${c}`} x1={(c + 1) * CELL} y1={r * CELL} x2={(c + 1) * CELL} y2={(r + 1) * CELL}
            stroke={wall ? "black" : "#bbb"} strokeWidth={wall ? THICK : THIN} strokeLinecap="square" />
        );
      }
    }
  }

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        Click a cell then type 1–9 to set a given (Backspace/0 clears). Click on the line between two cells to toggle
        a room wall there.
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p) => <li key={p.message}>{p.message}</li>)}
          </ul>
        </div>
      )}
      {repeated.size > 0 && (
        <div style={{ fontSize: "0.8rem", color: "#e69500", marginBottom: "0.5rem" }}>
          {repeated.size} given{repeated.size === 1 ? "" : "s"} marked red repeat a digit in a row, column or room —
          check for a misread.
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
          {walls}
          <rect x={0} y={0} width={N * CELL} height={N * CELL} fill="none" stroke="black" strokeWidth={THICK} />

          {canon.hints.map((rowArr, row) =>
            rowArr.map((val, col) =>
              val > 0 ? (
                <text
                  key={`hint-${row}-${col}`}
                  x={col * CELL + CELL / 2}
                  y={row * CELL + CELL / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={22}
                  fontWeight="bold"
                  fontFamily="sans-serif"
                  fill={repeated.has(`${col},${row}`) ? RED : "black"}
                  pointerEvents="none"
                >
                  {val}
                </text>
              ) : null
            )
          )}

          {/* A wrong-size room shows its size in each of its cells' corner. */}
          {sizes.map((rowArr, row) =>
            rowArr.map((n, col) =>
              n !== N ? (
                <text
                  key={`size-${row}-${col}`}
                  x={col * CELL + 4}
                  y={row * CELL + 11}
                  fontSize={9}
                  fontFamily="sans-serif"
                  fill="#c33"
                  pointerEvents="none"
                >
                  {n}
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
