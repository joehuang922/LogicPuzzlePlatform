import { useState, useMemo, useCallback, useEffect } from "react";
import { boxlessDims } from "@puzzle/solver";
import { ChainSudokuCanon } from "../types/canon";
import { GAP_CELL, gapBoard, BoxPlates, cellX, cellY, cellCx, cellCy } from "./gapGrid";
import ChainLinks from "./ChainLinks";
import {
  CHAIN_MAX_SIZE,
  CHAIN_MIN_SIZE,
  LINK_DIRS,
  ChainLinkDir,
  chainBoardHit,
  chainRepeatedGivens,
  chainSizes,
  chainSudokuFormatProblems,
} from "./chainSudokuRules";

interface ChainSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const PAD = 12;
const RED = "#d32f2f";
const DEFAULT_SIZE = 6;

const isGrid = (v: unknown, rows: number, cols: number) =>
  Array.isArray(v) && v.length === rows && v.every((r) => Array.isArray(r) && r.length === cols);

const linkShape = (dir: ChainLinkDir, n: number): [number, number] =>
  dir === "h" ? [n, n - 1] : dir === "v" ? [n - 1, n] : [n - 1, n - 1];

/** The canon if its grids fit one N x N board (4..9), else null. */
function parseCanon(json: string): ChainSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    const n = Array.isArray(parsed.hints) ? parsed.hints.length : 0;
    if (n < CHAIN_MIN_SIZE || n > CHAIN_MAX_SIZE || !isGrid(parsed.hints, n, n)) return null;
    if (!parsed.links || !LINK_DIRS.every((dir) => isGrid(parsed.links[dir], ...linkShape(dir, n)))) return null;
    return parsed as ChainSudokuCanon;
  } catch {}
  return null;
}

const resize = (rows: number[][] | undefined, h: number, w: number, keep: (v: number) => boolean) =>
  Array.from({ length: h }, (_, r) =>
    Array.from({ length: w }, (_, c) => {
      const v = rows?.[r]?.[c] ?? 0;
      return keep(v) ? v : 0;
    })
  );

/** `canon` on an N x N board: the top-left of its givens and links kept. */
function reshaped(canon: ChainSudokuCanon | null, n: number): ChainSudokuCanon {
  const style = (v: number) => v >= 1 && v <= 3;
  const links = Object.fromEntries(
    LINK_DIRS.map((dir) => [dir, resize(canon?.links[dir], ...linkShape(dir, n), style)])
  ) as ChainSudokuCanon["links"];
  return { hints: resize(canon?.hints, n, n, (v) => v >= 1 && v <= n), links };
}

// Compact JSON: one array row per line keeps the grids readable.
function formatCanon(canon: ChainSudokuCanon): string {
  const block = (rows: number[][], indent: string) => rows.map((r) => `${indent}${JSON.stringify(r)}`).join(",\n");
  const links = LINK_DIRS.map((dir) => `    "${dir}": [\n${block(canon.links[dir], "      ")}\n    ]`).join(",\n");
  return `{\n  "hints": [\n${block(canon.hints, "    ")}\n  ],\n  "links": {\n${links}\n  }\n}`;
}

export default function ChainSudokuEditor({ initialJson, onChange }: ChainSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() =>
    initialJson.trim() ? initialJson : formatCanon(reshaped(null, DEFAULT_SIZE))
  );
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);
  const n = canon?.hints.length ?? DEFAULT_SIZE;

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [activeCell, setActiveCell] = useState<string | null>(null);

  const updateJson = useCallback((next: ChainSudokuCanon) => setJsonText(formatCanon(next)), []);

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

  const cycleLink = useCallback(
    (dir: ChainLinkDir, r: number, c: number) => {
      if (!canon) return;
      const grid = canon.links[dir].map((line) => [...line]);
      grid[r][c] = ((grid[r][c] ?? 0) + 1) % 4;
      updateJson({ ...canon, links: { ...canon.links, [dir]: grid } });
    },
    [canon, updateJson]
  );

  useEffect(() => {
    if (!activeCell) return;
    function handleKey(e: KeyboardEvent) {
      const digit = parseInt(e.key, 10);
      if (digit >= 1 && digit <= n) setHint(digit);
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") setHint(0);
      else if (e.key === "Escape") setActiveCell(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, setHint, n]);

  const checks = useMemo(
    () =>
      canon
        ? { problems: chainSudokuFormatProblems(canon), repeated: chainRepeatedGivens(canon), sizes: chainSizes(canon) }
        : null,
    [canon]
  );

  if (!canon || !checks) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid chain sudoku JSON: needs hints N x N (N from 4 to 9) and links h N x N-1, v N-1 x N, dr and dl
          N-1 x N-1. Fix the textarea below or start an empty board.
        </p>
        <div style={{ marginBottom: "1rem" }}>
          <button onClick={() => updateJson(reshaped(null, DEFAULT_SIZE))}>Create empty 6x6</button>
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
  const size = gapBoard(n) + PAD * 2;

  const onBoardClick = (e: React.MouseEvent<SVGRectElement>) => {
    const svg = e.currentTarget.ownerSVGElement!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    const hit = chainBoardHit(p.x - PAD, p.y - PAD, n);
    if (!hit) return;
    if (hit.kind === "cell") {
      const key = `${hit.col},${hit.row}`;
      setActiveCell((prev) => (prev === key ? null : key));
    } else {
      cycleLink(hit.dir, hit.r, hit.c);
      setActiveCell(null);
    }
  };

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "0.6rem", fontSize: "0.85rem" }}>
        <label>
          Size{" "}
          <select
            value={n}
            onChange={(e) => {
              setActiveCell(null);
              updateJson(reshaped(canon, Number(e.target.value)));
            }}
          >
            {Array.from({ length: CHAIN_MAX_SIZE - CHAIN_MIN_SIZE + 1 }, (_, i) => CHAIN_MAX_SIZE - i).map((k) => (
              <option key={k} value={k}>
                {k}x{k}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        Click a cell then type 1–{n} to set a given (Backspace/0 clears). Click a gap to cycle its link: none → black →
        grey → white. In a corner gap the click goes to the diagonal it is nearer.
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
      {repeated.size > 0 && (
        <div style={{ fontSize: "0.8rem", color: RED, marginBottom: "0.5rem" }}>
          Givens marked red repeat a digit in a row, column or chain — check for a misread.
        </div>
      )}

      <svg
        width={Math.min(size, 520)}
        viewBox={`0 0 ${size} ${size}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <BoxPlates dims={boxlessDims(n)} />
          <ChainLinks links={canon.links} />

          {Array.from({ length: n * n }, (_, i) => {
            const col = i % n;
            const row = Math.floor(i / n);
            const key = `${col},${row}`;
            const bad = problemCells.has(key);
            return (
              <rect
                key={`cell-${key}`}
                x={cellX(col)}
                y={cellY(row)}
                width={GAP_CELL}
                height={GAP_CELL}
                fill={activeCell === key ? "#bbdefb" : "white"}
                stroke={bad ? RED : "#3a2430"}
                strokeWidth={bad ? 2.4 : 1.2}
                pointerEvents="none"
              />
            );
          })}

          {/* A chain of the wrong size shows its size in its cells' corners. */}
          {sizes.map((line, row) =>
            line.map((s, col) =>
              s !== 0 && s !== n ? (
                <text
                  key={`size-${row}-${col}`}
                  x={cellX(col) + GAP_CELL - 3}
                  y={cellY(row) + GAP_CELL - 3}
                  textAnchor="end"
                  fontSize={9}
                  fontFamily="sans-serif"
                  fill={RED}
                  pointerEvents="none"
                >
                  {s}
                </text>
              ) : null
            )
          )}

          {canon.hints.map((rowArr, row) =>
            rowArr.map((val, col) =>
              val > 0 ? (
                <text
                  key={`hint-${row}-${col}`}
                  x={cellCx(col)}
                  y={cellCy(row)}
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

          {/* One click target over the board: squares, side gaps and corner gaps. */}
          <rect
            x={0}
            y={0}
            width={gapBoard(n)}
            height={gapBoard(n)}
            fill="transparent"
            style={{ cursor: "pointer" }}
            onClick={onBoardClick}
          />
        </g>
      </svg>
    </div>
  );
}
