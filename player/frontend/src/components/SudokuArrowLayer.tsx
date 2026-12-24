/**
 * Arrow sudoku's arrows: a circle in the first cell, a thin line from its edge through the
 * cell centres, and a notched head past the last cell's centre, beside a digit there. Mid
 * grey (a theme neutral), or red when broken. Cells are [row, col].
 */
export default function SudokuArrowLayer({
  cell,
  arrows,
  broken,
  color = "#999",
}: {
  cell: number;
  arrows: number[][][];
  /** Indices of arrows whose sum is broken: drawn red. */
  broken?: Set<number>;
  color?: string;
}) {
  return (
    <g pointerEvents="none">
      {arrows.map((arrow, i) => {
        if (arrow.length === 0) return null;
        const stroke = broken?.has(i) ? "#d32f2f" : color;
        const width = cell * 0.045;
        const radius = cell * 0.42;
        const pts = arrow.map(([r, c]) => [(c + 0.5) * cell, (r + 0.5) * cell]);
        const unit = (a: number[], b: number[]) => {
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        };
        const parts = [
          <circle key="ring" cx={pts[0][0]} cy={pts[0][1]} r={radius} fill="none" stroke={stroke} strokeWidth={width} />,
        ];
        if (pts.length > 1) {
          const [sx, sy] = unit(pts[0], pts[1]);
          const end = pts[pts.length - 1];
          const [dx, dy] = unit(pts[pts.length - 2], end);
          const at = (along: number, across: number) =>
            `${end[0] + (dx * along - dy * across) * cell},${end[1] + (dy * along + dx * across) * cell}`;
          const line = [`${pts[0][0] + sx * radius},${pts[0][1] + sy * radius}`, ...pts.slice(1, -1).map((p) => p.join(",")), at(0.22, 0)];
          parts.push(
            <polyline key="line" points={line.join(" ")} fill="none" stroke={stroke} strokeWidth={width} strokeLinejoin="round" />,
            <polygon key="head" points={[at(0.46, 0), at(0.16, 0.12), at(0.22, 0), at(0.16, -0.12)].join(" ")} fill={stroke} />
          );
        }
        return <g key={i}>{parts}</g>;
      })}
    </g>
  );
}
