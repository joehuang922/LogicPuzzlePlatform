import type { CSSProperties } from "react";

// Shown after the solver gate rejected a puzzle only because it timed out. Resubmits
// with allowUnverified: the server skips the gate, stores the puzzle as "unknown" (in the
// flagged review list) and retries it in the background with a 5-minute budget.
export default function OverrideGateButton({
  onClick,
  disabled,
  style,
}: {
  onClick: () => void;
  disabled?: boolean;
  style?: CSSProperties;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title="The solver timed out on this puzzle. Register it without a uniqueness proof: it is listed under flagged puzzles while a background retry with a longer budget (up to 5 minutes) checks it."
      style={{ background: "#fff", color: "#b26a00", border: "1px solid #b26a00", cursor: "pointer", ...style }}
    >
      Override solver timeout
    </button>
  );
}
