import { useEffect, useState } from "react";
import { PuzzleDefinition, PuzzleRenderer } from "../types/puzzle";
import { boardThemeCss, boardThemeOf, loadCosmetics, onCosmeticsChange } from "../cosmetics";

const rendererRegistry = new Map<number, PuzzleRenderer>();

export function registerRenderer(renderer: PuzzleRenderer) {
  rendererRegistry.set(renderer.puzzleType, renderer);
}

export function getRenderer(puzzleType: number): PuzzleRenderer | undefined {
  return rendererRegistry.get(puzzleType);
}

interface PuzzleBoardProps {
  puzzle: PuzzleDefinition;
  initialAnswer?: Record<string, unknown> | null;
  /** Exact values to seed the board with (undo/redo); see PuzzleState.restoreValues. */
  restoreValues?: Record<string, number> | null;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  liveValidate?: boolean;
}

export default function PuzzleBoard({ puzzle, initialAnswer, restoreValues, onValuesChange, onComplete, liveValidate }: PuzzleBoardProps) {
  const renderer = getRenderer(puzzle.puzzleType);

  if (!renderer) {
    return (
      <div style={{ padding: "2rem", textAlign: "center", color: "#666" }}>
        <p>
          No renderer registered for puzzle type:{" "}
          <strong>{puzzle.puzzleType}</strong>
        </p>
        <p>Puzzle type support has not been implemented yet.</p>
      </div>
    );
  }

  return (
    <BoardThemeFrame>
      {renderer.render(puzzle, { puzzleId: puzzle.id, playerGrid: initialAnswer ?? {}, restoreValues: restoreValues ?? undefined, startedAt: "", lastUpdatedAt: "" }, onValuesChange, onComplete, liveValidate)}
    </BoardThemeFrame>
  );
}

/** Applies the player's board theme and line style (cosmetics.ts) to the board inside. */
export function BoardThemeFrame({ children }: { children: React.ReactNode }) {
  const [{ choice, theme }, setState] = useState(() => ({ choice: loadCosmetics(), theme: boardThemeOf(loadCosmetics()) }));
  useEffect(() => onCosmeticsChange(() => setState({ choice: loadCosmetics(), theme: boardThemeOf(loadCosmetics()) })), []);
  const css = boardThemeCss(theme, choice.line);
  return (
    <div className={`board-theme theme-${theme} line-${choice.line}`}>
      {css && <style>{css}</style>}
      {children}
    </div>
  );
}
