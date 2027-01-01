import RelayCellLayer from "./RelayCellLayer";
import { useState, useEffect, useCallback, useMemo, useRef, ReactNode } from "react";
import { useBoardUiState } from "../hooks/useBoardUiState";
import { useIsMobile } from "../hooks/useIsMobile";
import { nextPlacement, cellLabel, sudokuGeometry, SudokuDims } from "@puzzle/solver";
import DigitBar from "./DigitBar";
import RadialInput from "./RadialInput";
import { GAP_CELL, gapBoard, BoxPlates, cellX, cellY, cellCx, cellCy, rightGapCenter, downGapCenter } from "./gapGrid";

// The player board shared by sudoku variants whose clues sit in the gaps between
// neighbouring cells (unequal sudoku's signs, joint sudoku's joints), in the print-style
// gap grid layout (gapGrid.tsx). The variant supplies its gap clue drawing and its rule
// check; cell input, pencil notes, the Hint button and the layout are shared.

/** Conflicts on the grid: cells keyed "col,row"; gaps "r:row,col" (right) / "d:row,col" (down). */
export interface GapConflicts {
  cells: Set<string>;
  gaps: Set<string>;
}

/** One gap to draw: between (row, col) and its right (`horizontal`) or lower neighbour. */
export interface GapClueProps {
  row: number;
  col: number;
  horizontal: boolean;
  cx: number;
  cy: number;
  /** The gap breaks the rules and live validation is on. */
  error: boolean;
}

export interface GapSudokuBoardProps {
  /** For the Hint button's solver plugin, which reads `canon`. */
  puzzleType: number;
  canon: { hints: number[][] };
  dims: SudokuDims;
  /** Rule check on a (partly) filled N x N grid (0 = empty). Keep it stable (useCallback). */
  findConflicts: (grid: number[][]) => GapConflicts;
  renderGap: (gap: GapClueProps) => ReactNode;
  /** Board-UI-state key for the note-mode toggle. */
  noteModeKey: string;
  /** What the hint's cell is worked out from, e.g. "the board and its signs". */
  hintSource: string;
  initialUserValues?: Record<string, number>;
  // Pencil-mark candidates keyed by "col,row"; each an ascending digit list.
  initialNotes?: Record<string, number[]>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
  readonly?: boolean;
}

const PAD = GAP_CELL;
const RED = "#d32f2f";

// The hint affordance's view model, as sudoku's: the next cell to fill (its digit is
// never shown), or a plain message.
type HintView = { kind: "cell"; key: string; label: string } | { kind: "message"; text: string };

function notesFromInitial(initial: Record<string, number[]> | undefined, n: number): Record<string, Set<number>> {
  const map: Record<string, Set<number>> = {};
  if (initial) {
    for (const [key, digits] of Object.entries(initial)) {
      const set = new Set(digits.filter((d) => d >= 1 && d <= n));
      if (set.size > 0) map[key] = set;
    }
  }
  return map;
}

export default function GapSudokuBoard({
  puzzleType,
  canon,
  dims,
  findConflicts,
  renderGap,
  noteModeKey,
  hintSource,
  initialUserValues,
  initialNotes,
  onValuesChange,
  onComplete,
  liveValidate,
  readonly,
}: GapSudokuBoardProps) {
  const { hints } = canon;
  const isMobile = useIsMobile();
  const n = dims.size;
  const geo = useMemo(() => sudokuGeometry(dims), [dims]);
  const width = gapBoard(n) + PAD * 2;
  const height = gapBoard(n) + PAD * 2;

  const [userValues, setUserValues] = useState<Record<string, number>>(initialUserValues ?? {});
  const [notes, setNotes] = useState<Record<string, Set<number>>>(() => notesFromInitial(initialNotes, n));
  const [noteMode, setNoteMode] = useBoardUiState(noteModeKey, false);
  const [activeCell, setActiveCell] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<string | null>(null);

  // One flat map: answers under "col,row", note flags under "n:col,row:digit" -> 1.
  useEffect(() => {
    const flat: Record<string, number> = { ...userValues };
    for (const [key, set] of Object.entries(notes)) {
      if (userValues[key] != null && userValues[key] > 0) continue;
      for (const digit of set) flat[`n:${key}:${digit}`] = 1;
    }
    onValuesChange?.(flat);
  }, [userValues, notes, onValuesChange]);

  const hintCells = useMemo(() => {
    const set = new Set<string>();
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++) if (hints[row]?.[col] > 0) set.add(`${col},${row}`);
    return set;
  }, [hints, n]);

  const grid = useMemo(
    () =>
      Array.from({ length: n }, (_, row) =>
        Array.from({ length: n }, (_, col) => {
          const hint = hints[row]?.[col] ?? 0;
          return hint > 0 ? hint : userValues[`${col},${row}`] ?? 0;
        })
      ),
    [hints, userValues, n]
  );

  const conflicts = useMemo(() => findConflicts(grid), [grid, findConflicts]);

  const completedRef = useRef(false);
  useEffect(() => {
    if (completedRef.current || readonly) return;
    const full = grid.every((row) => row.every((v) => v > 0));
    if (full && conflicts.cells.size === 0 && conflicts.gaps.size === 0) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [grid, conflicts, onComplete, readonly]);

  // --- Hint (docs/auto-solve), as sudoku: the solver's next cell whose digit can be
  // worked out from the committed board, gap clues included. Never shows the digit.
  const [hint, setHint] = useState<HintView | null>(null);

  const requestHint = useCallback(() => {
    // Hints take the entries as correct; a conflict makes the candidates unsound.
    if (conflicts.cells.size > 0 || conflicts.gaps.size > 0) {
      setHint({ kind: "message", text: "Fix the conflicting cells first — hints assume your entries are correct." });
      return;
    }
    const step = nextPlacement(puzzleType, canon, userValues);
    if (step?.placement) {
      const id = step.placement.cell;
      setHint({ kind: "cell", key: `${id % n},${Math.floor(id / n)}`, label: cellLabel(id, n) });
      return;
    }
    const complete = grid.every((row) => row.every((v) => v > 0));
    setHint({ kind: "message", text: complete ? "The board is already complete." : "No hint is available from here." });
  }, [conflicts, canon, userValues, grid, n]);

  // A hint reflects a specific board; once the player changes it, drop the stale hint.
  const userValuesAtHint = useRef(userValues);
  useEffect(() => {
    if (hint && userValues !== userValuesAtHint.current) setHint(null);
    userValuesAtHint.current = userValues;
  }, [userValues, hint]);

  const highlightSource = activeCell ?? hoveredCell;
  const highlightedCells = useMemo(() => {
    const set = new Set<string>();
    if (!highlightSource) return set;
    const [col, row] = highlightSource.split(",").map(Number);
    // Peers: the cell's row, column and box (if any).
    for (const peer of geo.peers[row * n + col] ?? []) set.add(geo.key(peer));
    return set;
  }, [highlightSource, geo, n]);

  const activeHasAnswer = activeCell != null && (userValues[activeCell] ?? 0) > 0;
  const effectiveNoteMode = noteMode && !activeHasAnswer;

  const enterValue = useCallback(
    (digit: number) => {
      if (!activeCell) return;
      if (noteMode && (userValues[activeCell] ?? 0) === 0) {
        setNotes((prev) => {
          const next = { ...prev };
          const set = new Set(next[activeCell] ?? []);
          if (set.has(digit)) set.delete(digit);
          else set.add(digit);
          if (set.size === 0) delete next[activeCell];
          else next[activeCell] = set;
          return next;
        });
        return;
      }
      setUserValues((prev) => ({ ...prev, [activeCell]: digit }));
      setNotes((prev) => {
        if (!prev[activeCell]) return prev;
        const next = { ...prev };
        delete next[activeCell];
        return next;
      });
      setActiveCell(null);
    },
    [activeCell, noteMode, userValues]
  );

  const clearValue = useCallback(() => {
    if (!activeCell) return;
    if (noteMode && (userValues[activeCell] ?? 0) === 0) {
      setNotes((prev) => {
        if (!prev[activeCell]) return prev;
        const next = { ...prev };
        delete next[activeCell];
        return next;
      });
      return;
    }
    setUserValues((prev) => {
      const next = { ...prev };
      delete next[activeCell];
      return next;
    });
    setActiveCell(null);
  }, [activeCell, noteMode, userValues]);

  useEffect(() => {
    if (!activeCell) return;
    function handleKey(e: KeyboardEvent) {
      const digit = parseInt(e.key, 10);
      if (digit >= 1 && digit <= n) enterValue(digit);
      else if (e.key === "Backspace" || e.key === "Delete") clearValue();
      else if (e.key === "Escape") setActiveCell(null);
      else if (e.key === "n" || e.key === "N") {
        if (!activeHasAnswer) setNoteMode((m) => !m);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [activeCell, activeHasAnswer, enterValue, clearValue, setNoteMode, n]);

  function handleCellClick(key: string) {
    if (readonly || hintCells.has(key)) return;
    setActiveCell((prev) => (prev === key ? null : key));
  }

  const showConflicts = !!liveValidate && !readonly;

  const cellFill = (key: string) => {
    if (key === highlightSource) return "#bbdefb";
    if (hint?.kind === "cell" && hint.key === key) return "#fff59d";
    if (highlightedCells.has(key)) return "#e8f2fc";
    return "white";
  };

  return (
    <div style={{ maxWidth: width, width: "100%", paddingBottom: isMobile && activeCell ? 60 : 0 }}>
      {!readonly && (
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.5rem" }}>
          <button
            onClick={requestHint}
            style={{
              fontSize: "0.85rem",
              padding: "0.35rem 0.9rem",
              background: "#1976d2",
              color: "white",
              border: "none",
              borderRadius: 4,
              cursor: "pointer",
            }}
            title="Suggest the next logical step"
          >
            Hint
          </button>
          {hint && (
            <button
              onClick={() => setHint(null)}
              style={{
                fontSize: "0.85rem",
                padding: "0.35rem 0.9rem",
                background: "#f0f0f0",
                border: "1px solid #ccc",
                borderRadius: 4,
                cursor: "pointer",
              }}
            >
              Clear hint
            </button>
          )}
        </div>
      )}

      {hint && !readonly && (
        <div
          style={{
            marginBottom: "0.6rem",
            padding: "0.6rem 0.8rem",
            background: hint.kind === "message" ? "#fff8e1" : "#e3f2fd",
            border: `1px solid ${hint.kind === "message" ? "#ffe082" : "#90caf9"}`,
            borderRadius: 6,
            fontSize: "0.85rem",
            lineHeight: 1.4,
          }}
        >
          {hint.kind === "cell" && (
            <>
              <div style={{ fontWeight: 600, marginBottom: "0.2rem" }}>Next cell: {hint.label}</div>
              <div style={{ color: "#333" }}>Its digit can be worked out from {hintSource} as they stand.</div>
            </>
          )}
          {hint.kind === "message" && <div style={{ color: "#333" }}>{hint.text}</div>}
        </div>
      )}

      <svg
        width="100%"
        viewBox={`0 0 ${width} ${height}`}
        style={{ outline: "none", userSelect: "none", display: "block", background: "white" }}
        tabIndex={0}
        onContextMenu={(e) => {
          if (activeCell) {
            e.preventDefault();
            setActiveCell(null);
          }
        }}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <RelayCellLayer part="under" cellX={cellX} cellY={cellY} size={GAP_CELL} />
          <BoxPlates dims={dims} />

          {/* Cells: white squares with a thin outline; also the click targets. */}
          {Array.from({ length: n * n }, (_, i) => {
            const col = i % n;
            const row = Math.floor(i / n);
            const key = `${col},${row}`;
            const isHint = hintCells.has(key);
            return (
              <rect
                key={`cell-${key}`}
                x={cellX(col)}
                y={cellY(row)}
                width={GAP_CELL}
                height={GAP_CELL}
                fill={cellFill(key)}
                stroke="#3a2430"
                strokeWidth={1.2}
                style={{ cursor: readonly || isHint ? "default" : "pointer" }}
                onMouseEnter={() => {
                  if (!activeCell && !readonly) setHoveredCell(key);
                }}
                onMouseLeave={() => {
                  if (!activeCell && !readonly) setHoveredCell(null);
                }}
                onClick={() => handleCellClick(key)}
              />
            );
          })}

          {/* Gap clues */}
          {Array.from({ length: n }, (_, r) =>
            Array.from({ length: n - 1 }, (_, c) => {
              const { x, y } = rightGapCenter(r, c);
              return (
                <g key={`r-${r}-${c}`}>
                  {renderGap({ row: r, col: c, horizontal: true, cx: x, cy: y, error: showConflicts && conflicts.gaps.has(`r:${r},${c}`) })}
                </g>
              );
            })
          )}
          {Array.from({ length: n - 1 }, (_, r) =>
            Array.from({ length: n }, (_, c) => {
              const { x, y } = downGapCenter(r, c);
              return (
                <g key={`d-${r}-${c}`}>
                  {renderGap({ row: r, col: c, horizontal: false, cx: x, cy: y, error: showConflicts && conflicts.gaps.has(`d:${r},${c}`) })}
                </g>
              );
            })
          )}

          {/* Givens */}
          {hints.map((rowArr, row) =>
            rowArr.map((val, col) => {
              if (val <= 0) return null;
              const key = `${col},${row}`;
              return (
                <text
                  key={`hint-${key}`}
                  x={cellCx(col)}
                  y={cellCy(row)}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={22}
                  fontWeight="bold"
                  fontFamily="sans-serif"
                  fill={showConflicts && conflicts.cells.has(key) ? RED : "black"}
                  pointerEvents="none"
                >
                  {val}
                </text>
              );
            })
          )}
          <RelayCellLayer part="over" cellX={cellX} cellY={cellY} size={GAP_CELL} />

          {/* Pencil-mark notes in a 3x3 sub-layout. */}
          {Object.entries(notes).map(([key, set]) => {
            if (hintCells.has(key) || (userValues[key] ?? 0) > 0) return null;
            const [col, row] = key.split(",").map(Number);
            const third = GAP_CELL / 3;
            return Array.from(set).map((digit) => {
              const sub = digit - 1;
              return (
                <text
                  key={`note-${key}-${digit}`}
                  x={cellX(col) + ((sub % 3) + 0.5) * third}
                  y={cellY(row) + (Math.floor(sub / 3) + 0.5) * third}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={third * 0.8}
                  fontFamily="sans-serif"
                  fill="#999"
                  pointerEvents="none"
                >
                  {digit}
                </text>
              );
            });
          })}

          {/* Player digits */}
          {Object.entries(userValues).map(([key, val]) => {
            if (activeCell === key || hintCells.has(key)) return null;
            const [col, row] = key.split(",").map(Number);
            return (
              <text
                key={`uv-${key}`}
                x={cellCx(col)}
                y={cellCy(row)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={22}
                fontFamily="sans-serif"
                fill={showConflicts && conflicts.cells.has(key) ? RED : "#888"}
                pointerEvents="none"
              >
                {val}
              </text>
            );
          })}

          {/* Radial input menu (desktop only; mobile uses the DigitBar below) */}
          {activeCell &&
            !isMobile &&
            (() => {
              const [col, row] = activeCell.split(",").map(Number);
              return (
                <RadialInput
                  cx={cellCx(col)}
                  cy={cellCy(row)}
                  backdrop={{ x: -PAD, y: -PAD, width, height }}
                  onDigit={enterValue}
                  onErase={clearValue}
                  onDismiss={() => setActiveCell(null)}
                  noteMode={effectiveNoteMode}
                  onToggleMode={() => setNoteMode((m) => !m)}
                  modeDisabled={activeHasAnswer}
                  max={n}
                />
              );
            })()}
        </g>
      </svg>

      {activeCell && isMobile && (
        <DigitBar
          max={n}
          onDigit={enterValue}
          onClear={clearValue}
          onDismiss={() => setActiveCell(null)}
          noteMode={effectiveNoteMode}
          onToggleMode={() => setNoteMode((m) => !m)}
          modeDisabled={activeHasAnswer}
        />
      )}
    </div>
  );
}
