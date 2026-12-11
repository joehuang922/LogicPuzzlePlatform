/**
 * A block arrow like the print, centred at (cx, cy) in a box of side `size`: white with
 * an ink outline, or solid ink when painted (a fake). Codes 1 up, 2 right, 3 down, 4 left.
 */
export function FakeArrowGlyph({
  dir,
  cx,
  cy,
  size,
  painted,
  error,
}: {
  dir: number;
  cx: number;
  cy: number;
  size: number;
  painted?: boolean;
  error?: boolean;
}) {
  const s = size / 2;
  const pts = [
    [0, -s],
    [s * 0.8, -s * 0.1],
    [s * 0.36, -s * 0.1],
    [s * 0.36, s],
    [-s * 0.36, s],
    [-s * 0.36, -s * 0.1],
    [-s * 0.8, -s * 0.1],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(" ");
  return (
    <polygon
      points={pts}
      fill={painted ? "#222" : "white"}
      stroke={error ? "#d32f2f" : "#222"}
      strokeWidth={error ? 2.5 : 1.5}
      strokeLinejoin="miter"
      transform={`translate(${cx},${cy}) rotate(${(dir - 1) * 90})`}
      pointerEvents="none"
    />
  );
}
