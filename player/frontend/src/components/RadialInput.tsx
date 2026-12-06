const RADIAL_RADIUS = 44;
const CIRCLE_RADIUS = 13;

// max + 1 slots evenly around the ring: index 0 is the erase button (top),
// indices 1..max are the digits going clockwise.
function ringPositions(max: number) {
  const slots = max + 1;
  return Array.from({ length: slots }, (_, i) => {
    const angle = ((i * 360) / slots - 90) * (Math.PI / 180);
    return { x: Math.cos(angle) * RADIAL_RADIUS, y: Math.sin(angle) * RADIAL_RADIUS };
  });
}
const RING_9 = ringPositions(9);

interface RadialInputProps {
  // Center of the dial, in the parent SVG group's coordinate space.
  cx: number;
  cy: number;
  // A full-board rectangle used as a tap-to-dismiss backdrop.
  backdrop: { x: number; y: number; width: number; height: number };
  onDigit: (digit: number) => void;
  onErase: () => void;
  onDismiss: () => void;
  // Optional note/answer mode toggle. When onToggleMode is provided, the dial's
  // (otherwise empty) center becomes a mode button. Omit for consumers without
  // notes (Kakuro, Combo Sudoku) to keep the classic answer-only dial.
  noteMode?: boolean;
  onToggleMode?: () => void;
  modeDisabled?: boolean;
  // Largest digit (default 9; a 6x6 board offers 1-6). At most 9: bigger boards use
  // the DigitBar number pad.
  max?: number;
}

// A contextual radial digit picker (1..max + erase), rendered as an SVG <g> so it
// can overlay a board at a chosen cell. Shared by Sudoku, Combo Sudoku, and
// Kakuro. The parent decides when to show it and where its center sits.
export default function RadialInput({ cx, cy, backdrop, onDigit, onErase, onDismiss, noteMode, onToggleMode, modeDisabled, max = 9 }: RadialInputProps) {
  const positions = max === 9 ? RING_9 : ringPositions(max);
  return (
    <g>
      <rect
        x={backdrop.x}
        y={backdrop.y}
        width={backdrop.width}
        height={backdrop.height}
        fill="transparent"
        onClick={onDismiss}
        onContextMenu={(e) => {
          e.preventDefault();
          onDismiss();
        }}
      />
      <circle
        cx={cx}
        cy={cy}
        r={RADIAL_RADIUS + CIRCLE_RADIUS + 4}
        fill="white"
        fillOpacity={0.9}
        stroke="#ccc"
        strokeWidth={1}
      />
      {positions.map((pos, i) => {
        const isErase = i === 0;
        const digit = i;
        const px = cx + pos.x;
        const py = cy + pos.y;
        return (
          <g
            key={`rad-${i}`}
            style={{ cursor: "pointer" }}
            onClick={(e) => {
              e.stopPropagation();
              if (isErase) onErase();
              else onDigit(digit);
            }}
          >
            <circle
              cx={px}
              cy={py}
              r={CIRCLE_RADIUS}
              fill="white"
              stroke={isErase ? "#c62828" : "#666"}
              strokeWidth={1.5}
            />
            {isErase ? (
              <g pointerEvents="none">
                <line x1={px - 5} y1={py - 5} x2={px + 5} y2={py + 5} stroke="#c62828" strokeWidth={2} strokeLinecap="round" />
                <line x1={px + 5} y1={py - 5} x2={px - 5} y2={py + 5} stroke="#c62828" strokeWidth={2} strokeLinecap="round" />
              </g>
            ) : (
              <text
                x={px}
                y={py}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={14}
                fontFamily="sans-serif"
                fill="#444"
                pointerEvents="none"
              >
                {digit}
              </text>
            )}
          </g>
        );
      })}
      {onToggleMode && (
        <g
          style={{ cursor: modeDisabled ? "not-allowed" : "pointer" }}
          onClick={(e) => {
            e.stopPropagation();
            if (!modeDisabled) onToggleMode();
          }}
        >
          <circle
            cx={cx}
            cy={cy}
            r={CIRCLE_RADIUS + 2}
            fill={noteMode ? "#1976d2" : "white"}
            fillOpacity={modeDisabled ? 0.4 : 1}
            stroke={noteMode ? "#1976d2" : "#666"}
            strokeWidth={1.5}
          />
          <text
            x={cx}
            y={cy}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={11}
            fontFamily="sans-serif"
            fontWeight="bold"
            fill={noteMode ? "white" : "#666"}
            fillOpacity={modeDisabled ? 0.5 : 1}
            pointerEvents="none"
          >
            123
          </text>
        </g>
      )}
    </g>
  );
}
