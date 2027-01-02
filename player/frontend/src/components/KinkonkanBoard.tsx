import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { KinkonkanCanon } from "../types/canon";
import { useBoardUiState } from "../hooks/useBoardUiState";
import { CountryRoadGrid, COUNTRY_ROAD_CELL } from "./CountryRoadBoard";
import {
  BACKSLASH,
  ClueLight,
  DOT,
  SIDES,
  SLASH,
  Slot,
  brokenClues,
  clueLights,
  dims,
  fromValues,
  parseClue,
  slotKey,
  toValues,
  validateKinkonkan,
  wallsOf,
} from "./kinkonkanRules";

interface KinkonkanBoardProps {
  canon: KinkonkanCanon;
  initialUserValues?: Record<string, number>;
  onValuesChange?: (values: Record<string, number>) => void;
  onComplete?: () => void;
  readonly?: boolean;
  liveValidate?: boolean;
}

export const KINKONKAN_CELL = COUNTRY_ROAD_CELL;
/** Room around the grid for the clues and, past them, the light's reflection counts. */
export const KINKONKAN_PAD = 46;
const CELL = KINKONKAN_CELL;
const PAD = KINKONKAN_PAD;
const ERROR = "#d32f2f";
const MARK = "#888";
/** How far from the border a clue and a count are centred. */
const CLUE_AT = 20;
const COUNT_AT = 38;

// One color per letter, none of them red: red is for errors. Same order on Android.
const LIGHT_COLORS = ["#1e88e5", "#f57c00", "#2e9d4f", "#8e44ad", "#00a3a3", "#d81b9a", "#8d6e33", "#5c6bc0", "#9bb000", "#00897b"];
const lightColor = (letter: string): string => LIGHT_COLORS[(letter.charCodeAt(0) - 65) % LIGHT_COLORS.length];

/** The point `out` outside the border at a slot. */
export function slotPoint(rows: number, cols: number, { side, index }: Slot, out: number): [number, number] {
  const mid = (index + 0.5) * CELL;
  if (side === "top") return [mid, -out];
  if (side === "bottom") return [mid, rows * CELL + out];
  return side === "left" ? [-out, mid] : [cols * CELL + out, mid];
}

/** Paper, grid, walls and the clues around them; shared with the editor. */
export function KinkonkanGrid({ canon, clueInk }: { canon: KinkonkanCanon; clueInk?: (slot: string, letter: string | null) => string }) {
  const { rows, cols } = dims(canon);
  const walls = useMemo(() => wallsOf(canon), [canon]);
  return (
    <>
      <rect x={-PAD} y={-PAD} width={cols * CELL + 2 * PAD} height={rows * CELL + 2 * PAD} fill="white" />
      <CountryRoadGrid canon={walls} />
      {SIDES.flatMap((side) =>
        canon.clues[side].map((text, index) => {
          if (text === "") return null;
          const [x, y] = slotPoint(rows, cols, { side, index }, CLUE_AT);
          const key = slotKey({ side, index });
          const ink = clueInk?.(key, parseClue(text)?.letter ?? null) ?? "#222";
          return (
            <text key={key} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={CELL * 0.47}
              fontFamily="sans-serif" fill={ink} fontWeight={ink === ERROR ? "bold" : "normal"} pointerEvents="none">
              {text}
            </text>
          );
        })
      )}
    </>
  );
}

/** One clue's light: its way through the grid, arrowheads where it isn't joined, its count. */
function LightPath({ light, rows, cols }: { light: ClueLight; rows: number; cols: number }) {
  const color = lightColor(light.letter);
  const points = [
    slotPoint(rows, cols, light.from, 0),
    ...light.cells.map(([r, c]) => [(c + 0.5) * CELL, (r + 0.5) * CELL]),
    slotPoint(rows, cols, light.exit, 0),
  ];
  const [tx, ty] = slotPoint(rows, cols, light.exit, 8);
  const [bx, by] = slotPoint(rows, cols, light.exit, 0);
  const across = light.exit.side === "top" || light.exit.side === "bottom";
  const count = (slot: Slot) => {
    const [x, y] = slotPoint(rows, cols, slot, COUNT_AT);
    return (
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={10} fontFamily="sans-serif" fill={color}>
        {light.count}
      </text>
    );
  };
  return (
    <g pointerEvents="none">
      <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke={color} strokeWidth={3}
        strokeOpacity={0.65} strokeLinejoin="round" strokeDasharray={light.second ? "6 6" : undefined} />
      {!light.joined && (
        <polygon points={`${tx},${ty} ${across ? `${bx - 5},${by} ${bx + 5},${by}` : `${bx},${by - 5} ${bx},${by + 5}`}`} fill={color} />
      )}
      {count(light.exit)}
      {light.joined && count(light.from)}
    </g>
  );
}

export default function KinkonkanBoard({
  canon,
  initialUserValues,
  onValuesChange,
  onComplete,
  readonly,
  liveValidate,
}: KinkonkanBoardProps) {
  const { rows, cols } = dims(canon);
  const svgWidth = cols * CELL + PAD * 2;
  const svgHeight = rows * CELL + PAD * 2;

  const [cells, setCells] = useState<number[][]>(() => fromValues(rows, cols, initialUserValues ?? {}));
  const [lightOn, setLightOn] = useBoardUiState("kinkonkan.light", false);
  const [picked, setPicked] = useBoardUiState<string | null>("kinkonkan.letter", null);
  const completedRef = useRef(false);

  useEffect(() => {
    onValuesChange?.(toValues(cells));
  }, [cells, onValuesChange]);

  useEffect(() => {
    if (completedRef.current) return;
    if (validateKinkonkan(canon, cells)) {
      completedRef.current = true;
      onComplete?.();
    }
  }, [cells, canon, onComplete]);

  // none -> / -> \ -> • -> none; right click backwards.
  const cycle = useCallback(
    (r: number, c: number, step: 1 | 3) => {
      if (readonly) return;
      setCells((prev) => prev.map((row, y) => (y === r ? row.map((x, i) => (i === c ? (x + step) % 4 : x)) : row)));
    },
    [readonly]
  );

  const lights = useMemo(
    () => (!readonly && (lightOn || picked) ? clueLights(canon, cells, picked) : []),
    [readonly, lightOn, picked, canon, cells]
  );
  const broken = useMemo(() => (liveValidate ? brokenClues(canon, cells) : null), [liveValidate, canon, cells]);

  const clueInk = (slot: string, letter: string | null) => {
    if (broken?.clues.has(slot)) return ERROR;
    return letter && lights.some((light) => light.letter === letter) ? lightColor(letter) : "#222";
  };

  return (
    <div style={{ maxWidth: svgWidth, width: "100%" }}>
      {!readonly && (
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 6, fontSize: 12 }}>
          <label style={{ cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}>
            <input type="checkbox" checked={lightOn} onChange={(e) => setLightOn(e.target.checked)} style={{ marginRight: 4 }} />
            Light
          </label>
          <span style={{ color: "#888" }}>
            {picked ? `Showing ${picked} only; tap it again to go back` : "Tap a clue to follow its light alone"}
          </span>
        </div>
      )}
      <svg
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        style={{ userSelect: "none", display: "block", border: "1px solid #ccc" }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`translate(${PAD},${PAD})`}>
          <KinkonkanGrid canon={canon} clueInk={clueInk} />

          {lights.map((light) => (
            <LightPath key={slotKey(light.from)} light={light} rows={rows} cols={cols} />
          ))}

          {cells.flatMap((row, r) =>
            row.map((x, c) => {
              const ink = broken?.cells.has(`${r},${c}`) ? ERROR : undefined;
              const [x1, y1, x2, y2] = [c * CELL + 4, r * CELL + 4, (c + 1) * CELL - 4, (r + 1) * CELL - 4];
              return (
                <g key={`c-${r}-${c}`}>
                  {x === SLASH && <line x1={x1} y1={y2} x2={x2} y2={y1} stroke={ink ?? "#222"} strokeWidth={4} strokeLinecap="round" />}
                  {x === BACKSLASH && <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink ?? "#222"} strokeWidth={4} strokeLinecap="round" />}
                  {x === DOT && <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r={3} fill={ink ?? MARK} />}
                  <rect
                    data-cell={`${r},${c}`}
                    x={c * CELL}
                    y={r * CELL}
                    width={CELL}
                    height={CELL}
                    fill="transparent"
                    style={{ cursor: readonly ? "default" : "pointer" }}
                    onClick={() => cycle(r, c, 1)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      cycle(r, c, 3);
                    }}
                  />
                </g>
              );
            })
          )}

          {!readonly &&
            SIDES.flatMap((side) =>
              canon.clues[side].map((text, index) => {
                const letter = parseClue(text)?.letter;
                if (!letter) return null;
                const [x, y] = slotPoint(rows, cols, { side, index }, PAD / 2);
                return (
                  <rect key={`t-${side}-${index}`} data-clue={slotKey({ side, index })} x={x - CELL / 2} y={y - CELL / 2} width={CELL}
                    height={CELL} fill="transparent" style={{ cursor: "pointer" }}
                    onClick={() => setPicked((prev) => (prev === letter ? null : letter))} />
                );
              })
            )}
        </g>
      </svg>
    </div>
  );
}
