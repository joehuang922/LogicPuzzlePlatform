/** The small cage-sum font for a cell of `cell` px. */
export function sumFont(cell: number): number {
  return cell / 4;
}

/**
 * Framed sudoku's cages: a dashed outline inset in each cage's cells along every side that
 * borders another cage or the board edge, joined at the corners (as printed), and each
 * sum small in its first cell's top-left corner on a paper knockout. Ink and paper are
 * theme neutrals.
 */
export default function FramedCageLayer({
  cell,
  sums,
  cageOf,
  brokenHeads,
}: {
  cell: number;
  sums: number[][];
  /** Each cell key's cage (its cell keys); cells of one cage share the same array. */
  cageOf: Map<string, string[]>;
  /** Heads of cages whose sum is broken: their sum turns red. */
  brokenHeads?: Set<string>;
}) {
  const n = 9;
  const S = cell;
  const I = cell * 0.1;
  const SUM_FONT = sumFont(cell);
  const same = (c1: number, r1: number, c2: number, r2: number) =>
    c2 >= 0 && c2 < n && r2 >= 0 && r2 < n && cageOf.get(`${c1},${r1}`) === cageOf.get(`${c2},${r2}`);
  // wall(c, r, dc, dr): the side of (c, r) facing (c+dc, r+dr) is a cage boundary.
  const wall = (c: number, r: number, dc: number, dr: number) => !same(c, r, c + dc, r + dr);
  const segs: JSX.Element[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x0 = c * S;
      const y0 = r * S;
      // A side's line runs between the two perpendicular sides: it stops at the inset
      // where that side is a wall, meets the neighbour's line where the outline runs
      // straight on, and reaches back by the inset at an inner (concave) corner.
      const reach = (wallSide: boolean, neighbourSame: boolean, neighbourWall: boolean) =>
        wallSide ? I : neighbourSame && neighbourWall ? 0 : -I;
      if (wall(c, r, 0, -1)) {
        const a = reach(wall(c, r, -1, 0), same(c, r, c - 1, r), wall(c - 1, r, 0, -1));
        const b = reach(wall(c, r, 1, 0), same(c, r, c + 1, r), wall(c + 1, r, 0, -1));
        segs.push(<line key={`t${c},${r}`} x1={x0 + a} y1={y0 + I} x2={x0 + S - b} y2={y0 + I} />);
      }
      if (wall(c, r, 0, 1)) {
        const a = reach(wall(c, r, -1, 0), same(c, r, c - 1, r), wall(c - 1, r, 0, 1));
        const b = reach(wall(c, r, 1, 0), same(c, r, c + 1, r), wall(c + 1, r, 0, 1));
        segs.push(<line key={`b${c},${r}`} x1={x0 + a} y1={y0 + S - I} x2={x0 + S - b} y2={y0 + S - I} />);
      }
      if (wall(c, r, -1, 0)) {
        const a = reach(wall(c, r, 0, -1), same(c, r, c, r - 1), wall(c, r - 1, -1, 0));
        const b = reach(wall(c, r, 0, 1), same(c, r, c, r + 1), wall(c, r + 1, -1, 0));
        segs.push(<line key={`l${c},${r}`} x1={x0 + I} y1={y0 + a} x2={x0 + I} y2={y0 + S - b} />);
      }
      if (wall(c, r, 1, 0)) {
        const a = reach(wall(c, r, 0, -1), same(c, r, c, r - 1), wall(c, r - 1, 1, 0));
        const b = reach(wall(c, r, 0, 1), same(c, r, c, r + 1), wall(c, r + 1, 1, 0));
        segs.push(<line key={`r${c},${r}`} x1={x0 + S - I} y1={y0 + a} x2={x0 + S - I} y2={y0 + S - b} />);
      }
    }
  }
  const labels: JSX.Element[] = [];
  sums.forEach((row, r) =>
    row.forEach((sum, c) => {
      if (!(sum > 0)) return;
      const key = `${c},${r}`;
      const text = String(sum);
      const w = text.length * SUM_FONT * 0.6 + 2;
      labels.push(
        <g key={`sum-${key}`}>
          <rect x={c * S + 1.5} y={r * S + 1.5} width={w} height={SUM_FONT + 1} fill="white" />
          <text
            x={c * S + 2.5}
            y={r * S + 1.5 + SUM_FONT / 2 + 0.5}
            dominantBaseline="central"
            fontSize={SUM_FONT}
            fontWeight="bold"
            fontFamily="sans-serif"
            fill={brokenHeads?.has(key) ? "#d32f2f" : "#222"}
          >
            {text}
          </text>
        </g>
      );
    })
  );
  return (
    <g pointerEvents="none">
      <g stroke="#222" strokeWidth={cell / 50} strokeDasharray={`${cell / 16} ${cell / 20}`}>
        {segs}
      </g>
      {labels}
    </g>
  );
}
