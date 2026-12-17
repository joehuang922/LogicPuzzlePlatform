import { useEffect, useState } from "react";
import { CosmeticView, PlayerXp } from "../api/client";
import {
  BoardPalette,
  CosmeticChoice,
  DARK_THEMES,
  FRAME_COLORS,
  FrameId,
  LINE_STYLES,
  LineId,
  loadCosmetics,
  onCosmeticsChange,
  PALETTES,
  SAME_THEME,
  saveCosmetics,
  ThemeId,
} from "../cosmetics";

const ACCENT = "#7e57c2";

/** The player's current cosmetic choice, following changes made anywhere on the page. */
export function useCosmetics(): CosmeticChoice {
  const [choice, setChoice] = useState(loadCosmetics);
  useEffect(() => onCosmeticsChange(() => setChoice(loadCosmetics())), []);
  return choice;
}

/**
 * Puts back the default for any saved choice that isn't unlocked (a choice
 * from another account's progress, or a requirement raised since), so boards
 * and the profile only ever show what the player has earned.
 */
export function dropLockedChoices(cosmetics: CosmeticView[]) {
  const choice = loadCosmetics();
  const ok = (kind: CosmeticView["kind"], id: string) => cosmetics.some((c) => c.kind === kind && c.id === id && c.unlocked);
  const fixed: CosmeticChoice = {
    theme: ok("theme", choice.theme) ? choice.theme : "classic",
    line: ok("line", choice.line) ? choice.line : "classic",
    frame: ok("frame", choice.frame) ? choice.frame : "none",
    title: ok("title", choice.title) ? choice.title : "none",
    darkTheme: choice.darkTheme !== SAME_THEME && !ok("theme", choice.darkTheme) ? SAME_THEME : choice.darkTheme,
  };
  if (JSON.stringify(fixed) !== JSON.stringify(choice)) saveCosmetics(fixed);
}

/** A level number in the chosen frame's ring (plain text with no frame). */
export function LevelBadge({ level, frame, size = 56 }: { level: number; frame: FrameId; size?: number }) {
  const f = FRAME_COLORS[frame];
  if (!f) {
    return <div style={{ fontSize: "1.6rem", fontWeight: 700, color: ACCENT, whiteSpace: "nowrap" }}>Lv {level}</div>;
  }
  const r = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Level ${level}`} style={{ flexShrink: 0 }}>
      <circle cx={r} cy={r} r={r - 4} fill="#fff" stroke={f.ring} strokeWidth={5} />
      {f.accent && <circle cx={r} cy={r} r={r - 1} fill="none" stroke={f.accent} strokeWidth={1.5} strokeDasharray={frame === "grid" ? "3 3" : undefined} />}
      <text x={r} y={r - 6} textAnchor="middle" fontSize={9} fill="#666">Lv</text>
      <text x={r} y={r + 12} textAnchor="middle" fontSize={18} fontWeight={700} fill={ACCENT}>{level}</text>
    </svg>
  );
}

// --- Previews -------------------------------------------------------------

const ROOMS = ["AABBC", "AABDC", "EEEDC", "EFFDD", "GFFHH"];
const SHADED = new Set(["0,2", "1,4", "2,1", "3,3", "4,0"]);
const DOTS = ["1,1", "2,3", "4,2"];
const CLUES: Record<string, string> = { "0,0": "2", "2,2": "1", "4,3": "0" };

function ThemePreview({ p }: { p: BoardPalette }) {
  const S = 18, P = 4, N = 5, W = N * S + 2 * P;
  const x = (c: number) => P + c * S;
  const y = (r: number) => P + r * S;
  const walls: JSX.Element[] = [];
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (c < N - 1 && ROOMS[r][c] !== ROOMS[r][c + 1]) walls.push(<line key={`v${r}${c}`} x1={x(c + 1)} y1={y(r)} x2={x(c + 1)} y2={y(r + 1)} stroke={p.ink} strokeWidth={2} />);
      if (r < N - 1 && ROOMS[r][c] !== ROOMS[r + 1][c]) walls.push(<line key={`h${r}${c}`} x1={x(c)} y1={y(r + 1)} x2={x(c + 1)} y2={y(r + 1)} stroke={p.ink} strokeWidth={2} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${W} ${W}`} width="100%" style={{ display: "block", borderRadius: 4 }} aria-hidden="true">
      <rect width={W} height={W} fill={p.paper} />
      <rect x={x(1)} y={y(3)} width={S} height={S} fill={p.highlight} />
      {[...SHADED].map((k) => { const [r, c] = k.split(",").map(Number); return <rect key={k} x={x(c)} y={y(r)} width={S} height={S} fill={p.shade} />; })}
      {[1, 2, 3, 4].map((i) => (
        <g key={i}>
          <line x1={x(i)} y1={P} x2={x(i)} y2={P + N * S} stroke={p.grid} strokeWidth={0.7} />
          <line x1={P} y1={y(i)} x2={P + N * S} y2={y(i)} stroke={p.grid} strokeWidth={0.7} />
        </g>
      ))}
      {walls}
      <rect x={P} y={P} width={N * S} height={N * S} fill="none" stroke={p.ink} strokeWidth={2.5} />
      {DOTS.map((k) => { const [r, c] = k.split(",").map(Number); return <circle key={k} cx={x(c) + S / 2} cy={y(r) + S / 2} r={2} fill={p.muted} />; })}
      {Object.entries(CLUES).map(([k, v]) => { const [r, c] = k.split(",").map(Number); return <text key={k} x={x(c) + S / 2} y={y(r) + S / 2 + 4} textAnchor="middle" fontSize={11} fontWeight={600} fill={p.ink}>{v}</text>; })}
    </svg>
  );
}

const LOOP: [number, number][] = [[0, 0], [3, 0], [3, 1], [4, 1], [4, 3], [1, 3], [1, 2], [0, 2]];

function LinePreview({ line, p }: { line: LineId; p: BoardPalette }) {
  const G = 20, Q = 10, W = 4 * G + 2 * Q, H = 3 * G + 2 * Q;
  const style = LINE_STYLES[line];
  const color = style ? (style.color in p ? p[style.color as keyof BoardPalette] : style.color) : p.muted;
  const pts = LOOP.map(([c, r]) => `${Q + c * G},${Q + r * G}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", borderRadius: 4, background: p.paper }} aria-hidden="true">
      {Array.from({ length: 20 }, (_, i) => <circle key={i} cx={Q + (i % 5) * G} cy={Q + Math.floor(i / 5) * G} r={1.5} fill={p.muted} />)}
      <polygon
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={style ? style.width : 3}
        strokeOpacity={style?.opacity}
        strokeLinejoin="round"
        strokeLinecap="round"
        style={style?.filter ? { filter: style.filter } : undefined}
      />
    </svg>
  );
}

// --- Panel ----------------------------------------------------------------

function Tile({ item, selected, onSelect, children }: {
  item: CosmeticView | undefined;
  selected: boolean;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  const unlocked = item?.unlocked ?? false;
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!unlocked}
      aria-pressed={selected}
      title={unlocked ? undefined : `Unlocks at: ${item?.requirement ?? "?"}`}
      style={{
        display: "flex", flexDirection: "column", gap: "0.35rem", padding: "0.5rem",
        border: `2px solid ${selected ? ACCENT : "#ddd"}`, borderRadius: 8, background: "#fff",
        cursor: unlocked ? "pointer" : "not-allowed", textAlign: "left", font: "inherit",
      }}
    >
      <div style={{ opacity: unlocked ? 1 : 0.7 }}>{children}</div>
      <strong style={{ fontSize: "0.85rem" }}>{item?.name ?? "?"}{selected && <span style={{ color: ACCENT }}> ✓</span>}</strong>
      <span style={{ fontSize: "0.75rem", color: unlocked ? "#4caf50" : "#888" }}>
        {unlocked ? "Unlocked" : `🔒 ${item?.requirement ?? ""}`}
      </span>
    </button>
  );
}

function Chip({ label, requirement, selected, unlocked, onSelect }: {
  label: string;
  requirement?: string;
  selected: boolean;
  unlocked: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      disabled={!unlocked}
      aria-pressed={selected}
      onClick={onSelect}
      title={unlocked ? undefined : `Unlocks at: ${requirement}`}
      style={{
        padding: "0.3rem 0.8rem", borderRadius: 999, font: "inherit", fontSize: "0.85rem",
        border: `2px solid ${selected ? ACCENT : "#ddd"}`, background: selected ? "#f3eefb" : "#fff",
        color: unlocked ? "#222" : "#999", cursor: unlocked ? "pointer" : "not-allowed",
      }}
    >
      {unlocked ? "" : "🔒 "}{label}
      {!unlocked && <span style={{ fontSize: "0.75rem" }}> · {requirement}</span>}
    </button>
  );
}

const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: "0.6rem", marginBottom: "1.5rem" };

export default function CosmeticsPanel({ xp, error }: { xp: PlayerXp | null; error: string | null }) {
  const choice = useCosmetics();
  if (error) return <p style={{ color: "red" }}>Couldn't load your unlocks: {error}</p>;
  if (xp === null) return <p style={{ color: "#666" }}>Loading...</p>;

  const of = (kind: CosmeticView["kind"]) => xp.cosmetics.filter((c) => c.kind === kind);
  const find = (kind: CosmeticView["kind"], id: string) => xp.cosmetics.find((c) => c.kind === kind && c.id === id);
  const set = (patch: Partial<CosmeticChoice>) => saveCosmetics({ ...choice, ...patch });
  const palette = PALETTES[choice.theme];
  const titles = of("title");
  const unlockedCount = xp.cosmetics.filter((c) => c.unlocked).length;

  return (
    <>
      <p style={{ color: "#555" }}>
        Unlocked {unlockedCount} of {xp.cosmetics.length}. Reach higher levels, master types and finish focus collections to unlock more. Your choices are saved on this device.
      </p>

      <h2>Board theme</h2>
      <div style={grid}>
        {of("theme").map((t) => (
          <Tile key={t.id} item={t} selected={choice.theme === t.id} onSelect={() => set({ theme: t.id as ThemeId })}>
            <ThemePreview p={PALETTES[t.id as ThemeId] ?? PALETTES.classic} />
          </Tile>
        ))}
      </div>

      <h3 style={{ marginBottom: "0.25rem" }}>In dark mode</h3>
      <p style={{ color: "#666", fontSize: "0.85rem", marginTop: 0 }}>Switch boards to a dark theme while your device is in dark mode.</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
        <Chip label="Keep my theme" selected={choice.darkTheme === SAME_THEME} unlocked onSelect={() => set({ darkTheme: SAME_THEME })} />
        {of("theme").filter((t) => DARK_THEMES.includes(t.id as ThemeId)).map((t) => (
          <Chip
            key={t.id}
            label={t.name}
            requirement={t.requirement}
            selected={choice.darkTheme === t.id}
            unlocked={t.unlocked}
            onSelect={() => set({ darkTheme: t.id as ThemeId })}
          />
        ))}
      </div>

      <h2>Line style</h2>
      <p style={{ color: "#666", fontSize: "0.85rem", marginTop: "-0.5rem" }}>For loop and path puzzles: Masyu, Slitherlink, Country Road, Number Link and others.</p>
      <div style={grid}>
        {of("line").map((l) => (
          <Tile key={l.id} item={l} selected={choice.line === l.id} onSelect={() => set({ line: l.id as LineId })}>
            <LinePreview line={l.id as LineId} p={palette} />
          </Tile>
        ))}
      </div>

      <h2>Level frame</h2>
      <div style={grid}>
        {of("frame").map((f) => (
          <Tile key={f.id} item={f} selected={choice.frame === f.id} onSelect={() => set({ frame: f.id as FrameId })}>
            <div style={{ display: "flex", justifyContent: "center", minHeight: 56, alignItems: "center" }}>
              <LevelBadge level={xp.level} frame={f.id as FrameId} />
            </div>
          </Tile>
        ))}
      </div>

      <h2>Title</h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.5rem" }}>
        {titles.map((t) => (
          <Chip
            key={t.id}
            label={t.name}
            requirement={t.requirement}
            selected={choice.title === t.id}
            unlocked={t.unlocked}
            onSelect={() => set({ title: t.id })}
          />
        ))}
      </div>
      {find("title", choice.title) === undefined && choice.title !== "none" && (
        <p style={{ color: "#888", fontSize: "0.85rem" }}>Your saved title isn't available any more.</p>
      )}
    </>
  );
}
