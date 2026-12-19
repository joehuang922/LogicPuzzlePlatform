// Diff-1 sudoku's double lines (二重線), drawn over a ruled grid's lines: each a white
// rounded bar outlined in ink, centred on the edge between two cells and about 80% of a
// cell long, so it interrupts the grid line beneath, as in print. Colours are the shared
// theme literals (white paper, #222 ink), so board themes recolor them.

const RED = "#d32f2f";

interface DoubleLineLayerProps {
  // Cell size in board units.
  cell: number;
  // rows x cols-1: 1 = a double line on the edge right of (row, col).
  right: number[][];
  // rows-1 x cols: 1 = a double line on the edge below (row, col).
  down: number[][];
  // Errors: On: broken edges ("r:row,col" / "d:row,col"). A broken double line is
  // outlined red; a broken plain edge (consecutive digits, no line) gets a red dash.
  broken?: Set<string>;
}

/** The bar for one edge: `vertical` is the edge between left and right neighbours. */
function Bar({ cx, cy, vertical, cell, color }: { cx: number; cy: number; vertical: boolean; cell: number; color: string }) {
  const len = cell * 0.8;
  const thick = Math.max(4, cell * 0.18);
  const [w, h] = vertical ? [thick, len] : [len, thick];
  return (
    <rect
      x={cx - w / 2}
      y={cy - h / 2}
      width={w}
      height={h}
      rx={thick / 2}
      fill="white"
      stroke={color}
      strokeWidth={Math.max(1, cell * 0.03)}
      pointerEvents="none"
    />
  );
}

/** A thin red dash where a double line is missing. */
function MissingDash({ cx, cy, vertical, cell }: { cx: number; cy: number; vertical: boolean; cell: number }) {
  const half = cell * 0.35;
  const [x1, y1, x2, y2] = vertical ? [cx, cy - half, cx, cy + half] : [cx - half, cy, cx + half, cy];
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={RED} strokeWidth={1.6} strokeDasharray="3 2" pointerEvents="none" />;
}

export default function DoubleLineLayer({ cell, right, down, broken }: DoubleLineLayerProps) {
  const out: JSX.Element[] = [];
  right.forEach((row, r) =>
    row.forEach((v, c) => {
      const cx = (c + 1) * cell;
      const cy = (r + 0.5) * cell;
      const bad = broken?.has(`r:${r},${c}`) ?? false;
      if (v === 1) out.push(<Bar key={`r${r},${c}`} cx={cx} cy={cy} vertical cell={cell} color={bad ? RED : "#222"} />);
      else if (bad) out.push(<MissingDash key={`r${r},${c}`} cx={cx} cy={cy} vertical cell={cell} />);
    })
  );
  down.forEach((row, r) =>
    row.forEach((v, c) => {
      const cx = (c + 0.5) * cell;
      const cy = (r + 1) * cell;
      const bad = broken?.has(`d:${r},${c}`) ?? false;
      if (v === 1) out.push(<Bar key={`d${r},${c}`} cx={cx} cy={cy} vertical={false} cell={cell} color={bad ? RED : "#222"} />);
      else if (bad) out.push(<MissingDash key={`d${r},${c}`} cx={cx} cy={cy} vertical={false} cell={cell} />);
    })
  );
  return <g>{out}</g>;
}
