import { useState, useMemo, useCallback, useEffect } from "react";
import { boxShapes, sudokuShapeFields, SudokuDims } from "@puzzle/solver";
import { CalcSudokuCanon } from "../types/canon";
import {
  GAP,
  GAP_CELL,
  gapBoard,
  BoxPlates,
  cellX,
  cellY,
  cellCx,
  cellCy,
  rightGapCenter,
  downGapCenter,
} from "./gapGrid";
import { CalcGapClue } from "./CalcSudokuBoard";
import { calcDims, calcSudokuConflicts, calcSudokuFormatProblems } from "./calcSudokuRules";

interface CalcSudokuEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

const PAD = 12;
const RED = "#d32f2f";

const MIN_SIZE = 4;
const MAX_SIZE = 9;

const isGrid = (v: unknown, rows: number, cols: number) =>
  Array.isArray(v) && v.length === rows && v.every((r) => Array.isArray(r) && r.length === cols);

/** The canon if its grids fit one N x N board (4..9) and its boxes tile it, else null. */
function parseCanon(json: string): CalcSudokuCanon | null {
  try {
    const parsed = JSON.parse(json);
    const n = Array.isArray(parsed.hints) ? parsed.hints.length : 0;
    if (n < MIN_SIZE || n > MAX_SIZE) return null;
    if (!isGrid(parsed.hints, n, n) || !isGrid(parsed.right, n, n - 1) || !isGrid(parsed.down, n - 1, n)) return null;
    if (parsed.right_num !== undefined && !isGrid(parsed.right_num, n, n - 1)) return null;
    if (parsed.down_num !== undefined && !isGrid(parsed.down_num, n - 1, n)) return null;
    const dims = calcDims(parsed);
    if (dims.size !== n) return null;
    return parsed as CalcSudokuCanon;
  } catch {}
  return null;
}

/** Default boxes for a new size: 3x3 on a 9x9, none on the smaller minis. */
function defaultDims(n: number): SudokuDims {
  return n === 9
    ? { roomWidth: 3, roomHeight: 3, size: 9, boxes: true }
    : { roomWidth: 0, roomHeight: 0, size: n, boxes: false };
}

const resize = (rows: number[][] | undefined, h: number, w: number, keep: (v: number) => boolean) =>
  Array.from({ length: h }, (_, r) =>
    Array.from({ length: w }, (_, c) => {
      const v = rows?.[r]?.[c] ?? 0;
      return keep(v) ? v : 0;
    })
  );

/** `canon` on an N x N board with `dims`' boxes: the top-left of its givens and clues kept. */
function reshaped(canon: CalcSudokuCanon | null, dims: SudokuDims): CalcSudokuCanon {
  const n = dims.size;
  return {
    ...sudokuShapeFields(dims),
    hints: resize(canon?.hints, n, n, (v) => v >= 1 && v <= n),
    right: resize(canon?.right, n, n - 1, (v) => v === 1 || v === 2),
    down: resize(canon?.down, n - 1, n, (v) => v === 1 || v === 2),
    right_num: resize(canon?.right_num, n, n - 1, (v) => Number.isInteger(v)),
    down_num: resize(canon?.down_num, n - 1, n, (v) => Number.isInteger(v)),
  };
}

function emptyCanon(n = 9): CalcSudokuCanon {
  return reshaped(null, defaultDims(n));
}

// Compact JSON: one array row per line keeps the grids readable. Shape fields first,
// only where they differ from the 9x9 default.
function formatCanon(canon: CalcSudokuCanon): string {
  const block = (rows: number[][]) => rows.map((r) => `    ${JSON.stringify(r)}`).join(",\n");
  const shape = Object.entries(sudokuShapeFields(calcDims(canon)))
    .map(([k, v]) => `  "${k}": ${JSON.stringify(v)},\n`)
    .join("");
  const grids: [string, number[][]][] = [
    ["hints", canon.hints],
    ["right", canon.right],
    ["down", canon.down],
    ["right_num", canon.right_num ?? canon.right.map((r) => r.map(() => 0))],
    ["down_num", canon.down_num ?? canon.down.map((r) => r.map(() => 0))],
  ];
  return `{\n${shape}${grids.map(([k, rows]) => `  "${k}": [\n${block(rows)}\n  ]`).join(",\n")}\n}`;
}

/** The box selector's value for `dims`: "none" or "WxH". */
const boxKey = (dims: SudokuDims) => (dims.boxes ? `${dims.roomWidth}x${dims.roomHeight}` : "none");

export default function CalcSudokuEditor({ initialJson, onChange }: CalcSudokuEditorProps) {
  const [jsonText, setJsonText] = useState(() =>
    initialJson.trim() ? initialJson : formatCanon(emptyCanon())
  );
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);
  const dims = useMemo(() => (canon ? calcDims(canon) : defaultDims(9)), [canon]);
  const n = dims.size;

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const [activeCell, setActiveCell] = useState<string | null>(null);
  // The selected gap, "r:row,col" / "d:row,col", and the number typed into it so far.
  const [activeGap, setActiveGap] = useState<string | null>(null);
  const [typed, setTyped] = useState("");

  const updateJson = useCallback((next: CalcSudokuCanon) => setJsonText(formatCanon(next)), []);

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

  /** Set a gap's sign and number at once (a gap holds one clue: the other is cleared). */
  const setGap = useCallback(
    (gap: string, sign: number, num: number) => {
      if (!canon) return;
      const [kind, pos] = gap.split(":");
      const [row, col] = pos.split(",").map(Number);
      const signKey = kind === "r" ? "right" : "down";
      const signs = canon[signKey].map((r) => [...r]);
      const nums = (canon[`${signKey}_num`] ?? canon[signKey].map((r) => r.map(() => 0))).map((r) => [...r]);
      signs[row][col] = sign;
      nums[row][col] = num;
      updateJson({ ...canon, [signKey]: signs, [`${signKey}_num`]: nums });
    },
    [canon, updateJson]
  );

  // Clicking a gap selects it and cycles its sign (none -> < -> > -> none), dropping any
  // number there; typing then sets a number instead.
  const clickGap = useCallback(
    (kind: "r" | "d", row: number, col: number) => {
      if (!canon) return;
      const signs = kind === "r" ? canon.right : canon.down;
      setGap(`${kind}:${row},${col}`, ((signs[row][col] ?? 0) + 1) % 3, 0);
      setActiveCell(null);
      setActiveGap(`${kind}:${row},${col}`);
      setTyped("");
    },
    [canon, setGap]
  );

  useEffect(() => {
    if (!activeCell && !activeGap) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setActiveCell(null);
        setActiveGap(null);
        return;
      }
      if (activeCell) {
        const digit = parseInt(e.key, 10);
        if (digit >= 1 && digit <= n) setHint(digit);
        else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") setHint(0);
        return;
      }
      if (!activeGap) return;
      if (e.key === "Backspace" || e.key === "Delete") {
        setTyped("");
        setGap(activeGap, 0, 0);
      } else if (e.key === "-") {
        setTyped("-");
        setGap(activeGap, 0, 0);
      } else if (/^[0-9]$/.test(e.key)) {
        const neg = typed.startsWith("-");
        const digits = (typed.replace("-", "") + e.key).replace(/^0+/, "").slice(-2);
        setTyped((neg ? "-" : "") + digits);
        const v = digits ? parseInt(digits, 10) : 0;
        setGap(activeGap, 0, neg ? -v : v);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, activeGap, typed, setHint, setGap, n]);

  // Givens that already repeat a digit or break a clue: almost always a misread.
  const conflicts = useMemo(() => (canon ? calcSudokuConflicts(canon.hints, canon) : null), [canon]);
  const problems = useMemo(() => (canon ? calcSudokuFormatProblems(canon) : []), [canon]);

  if (!canon || !conflicts) {
    return (
      <div style={{ padding: "1rem", border: "2px solid #c33", borderRadius: 8, background: "#fff8f8" }}>
        <p style={{ color: "#c33", margin: "0 0 1rem" }}>
          Invalid calc sudoku JSON: needs hints N x N (N from 4 to 9), right and right_num N x N-1, down and down_num N-1 x N, and
          boxes that tile the board (room_width x room_height = N, default 3x3), or &quot;boxes&quot;: false.
          Fix the textarea below or start an empty board.
        </p>
        <div style={{ marginBottom: "1rem", display: "flex", gap: "0.5rem" }}>
          <button onClick={() => updateJson(emptyCanon(9))}>Create empty 9x9</button>
          <button onClick={() => updateJson(emptyCanon(6))}>Create empty 6x6 (no boxes)</button>
        </div>
        <textarea
          style={{ width: "100%", minHeight: 200, fontFamily: "monospace", fontSize: "0.8rem", padding: "0.5rem" }}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
      </div>
    );
  }

  const size = gapBoard(n) + PAD * 2;
  const shapes = boxShapes(n);
  const conflictCount = conflicts.cells.size + conflicts.gaps.size;
  const problemGaps = new Set(problems.map((p) => p.key));

  return (
    <div style={{ border: "2px solid #4a90d9", borderRadius: 8, padding: "1rem", background: "#f8fbff" }}>
      <div style={{ display: "flex", gap: "1rem", alignItems: "center", marginBottom: "0.6rem", fontSize: "0.85rem" }}>
        <label>
          Size{" "}
          <select
            value={n}
            onChange={(e) => {
              setActiveCell(null);
              updateJson(reshaped(canon, defaultDims(Number(e.target.value))));
            }}
          >
            {Array.from({ length: MAX_SIZE - MIN_SIZE + 1 }, (_, i) => MAX_SIZE - i).map((k) => (
              <option key={k} value={k}>
                {k}x{k}
              </option>
            ))}
          </select>
        </label>
        <label>
          Boxes{" "}
          <select
            value={boxKey(dims)}
            onChange={(e) => {
              const v = e.target.value;
              const [w, h] = v.split("x").map(Number);
              updateJson(
                reshaped(canon, v === "none" ? { roomWidth: 0, roomHeight: 0, size: n, boxes: false } : { roomWidth: w, roomHeight: h, size: n, boxes: true })
              );
            }}
          >
            <option value="none">None (rows and columns only)</option>
            {shapes.map(([w, h]) => (
              <option key={`${w}x${h}`} value={`${w}x${h}`}>
                {w} wide x {h} tall
              </option>
            ))}
          </select>
        </label>
      </div>
      <div style={{ fontSize: "0.75rem", color: "#666", marginBottom: "0.75rem" }}>
        Click a cell then type 1–{n} to set a given (Backspace/0 clears). Click a gap between two cells to select it
        and cycle its sign: none → &lt; → &gt; (∧ → ∨ for vertical gaps). With a gap selected, type a sum (e.g. 11)
        or a difference (- then the digit, e.g. -3); Backspace clears it.
      </div>
      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem", marginBottom: "0.75rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p) => (
              <li key={p.text}>{p.text}</li>
            ))}
          </ul>
        </div>
      )}
      {conflictCount > 0 && (
        <div style={{ fontSize: "0.8rem", color: "#e69500", marginBottom: "0.5rem" }}>
          Givens marked red repeat a digit or break a clue — check for a misread.
        </div>
      )}

      <svg
        width={Math.min(size, 520)}
        viewBox={`0 0 ${size} ${size}`}
        style={{ border: "1px solid #ccc", userSelect: "none", display: "block", background: "white" }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <BoxPlates dims={dims} />

          {Array.from({ length: n * n }, (_, i) => {
            const col = i % n;
            const row = Math.floor(i / n);
            const key = `${col},${row}`;
            return (
              <rect
                key={`cell-${key}`}
                x={cellX(col)}
                y={cellY(row)}
                width={GAP_CELL}
                height={GAP_CELL}
                fill={activeCell === key ? "#bbdefb" : "white"}
                stroke="#3a2430"
                strokeWidth={1.2}
                style={{ cursor: "pointer" }}
                onClick={() => {
                  setActiveGap(null);
                  setActiveCell((prev) => (prev === key ? null : key));
                }}
              />
            );
          })}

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
                  fill={conflicts.cells.has(`${col},${row}`) ? RED : "black"}
                  pointerEvents="none"
                >
                  {val}
                </text>
              ) : null
            )
          )}

          {/* Gaps: sign plus a click target covering the whole gap. */}
          {Array.from({ length: n }, (_, r) =>
            Array.from({ length: n - 1 }, (_, c) => {
              const { x, y } = rightGapCenter(r, c);
              return (
                <g key={`r-${r}-${c}`}>
                  <CalcGapClue
                    canon={canon}
                    row={r}
                    col={c}
                    horizontal
                    cx={x}
                    cy={y}
                    color={conflicts.gaps.has(`r:${r},${c}`) || problemGaps.has(`r:${r},${c}`) ? RED : undefined}
                  />
                  <rect
                    x={x - GAP / 2}
                    y={cellY(r)}
                    width={GAP}
                    height={GAP_CELL}
                    fill={activeGap === `r:${r},${c}` ? "rgba(33, 150, 243, 0.25)" : "transparent"}
                    style={{ cursor: "pointer" }}
                    onClick={() => clickGap("r", r, c)}
                  />
                </g>
              );
            })
          )}
          {Array.from({ length: n - 1 }, (_, r) =>
            Array.from({ length: n }, (_, c) => {
              const { x, y } = downGapCenter(r, c);
              return (
                <g key={`d-${r}-${c}`}>
                  <CalcGapClue
                    canon={canon}
                    row={r}
                    col={c}
                    horizontal={false}
                    cx={x}
                    cy={y}
                    color={conflicts.gaps.has(`d:${r},${c}`) || problemGaps.has(`d:${r},${c}`) ? RED : undefined}
                  />
                  <rect
                    x={cellX(c)}
                    y={y - GAP / 2}
                    width={GAP_CELL}
                    height={GAP}
                    fill={activeGap === `d:${r},${c}` ? "rgba(33, 150, 243, 0.25)" : "transparent"}
                    style={{ cursor: "pointer" }}
                    onClick={() => clickGap("d", r, c)}
                  />
                </g>
              );
            })
          )}
        </g>
      </svg>
    </div>
  );
}
