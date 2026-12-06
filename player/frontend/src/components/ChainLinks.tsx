// Chain sudoku links on the gap grid, as printed: black = a solid dark bar; grey and
// white = a bar outlined dark and filled grey / white. Drawn black first, then grey, then
// white, so an outlined link crosses over a black one as in print. Draw them before the
// squares: each bar runs a little into its squares, under their outlines.
import type { ChainLinks as Links } from "@puzzle/solver";
import { LINK_DIRS, linkSegment } from "./chainSudokuRules";

const INK = "#3a2430";
// Keep in sync with Android ChainSudokuBoard's LINK_FILLS.
export const LINK_FILLS: Record<number, string> = { 2: "#9e9e9e", 3: "#ffffff" };
const BLACK_WIDTH = 3.2;
const OUTLINED_WIDTH = 6.4;
const OUTLINE = 1.3;
const OVERLAP = 1.5;

/** Extend a segment by `d` at both ends. */
function extended(s: { x1: number; y1: number; x2: number; y2: number }, d: number) {
  const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1;
  const ux = ((s.x2 - s.x1) / len) * d;
  const uy = ((s.y2 - s.y1) / len) * d;
  return { x1: s.x1 - ux, y1: s.y1 - uy, x2: s.x2 + ux, y2: s.y2 + uy };
}

export default function ChainLinks({ links }: { links: Links }) {
  const out: JSX.Element[] = [];
  for (const style of [1, 2, 3]) {
    for (const dir of LINK_DIRS) {
      const grid = links[dir] ?? [];
      grid.forEach((line, r) =>
        line.forEach((v, c) => {
          if (v !== style) return;
          const s = extended(linkSegment(dir, r, c), OVERLAP);
          const key = `${dir}-${r}-${c}`;
          if (style === 1) {
            out.push(<line key={key} {...s} stroke={INK} strokeWidth={BLACK_WIDTH} strokeLinecap="butt" />);
          } else {
            out.push(
              <g key={key}>
                <line {...s} stroke={INK} strokeWidth={OUTLINED_WIDTH} strokeLinecap="butt" />
                <line {...s} stroke={LINK_FILLS[style]} strokeWidth={OUTLINED_WIDTH - 2 * OUTLINE} strokeLinecap="butt" />
              </g>
            );
          }
        })
      );
    }
  }
  return <g pointerEvents="none">{out}</g>;
}
