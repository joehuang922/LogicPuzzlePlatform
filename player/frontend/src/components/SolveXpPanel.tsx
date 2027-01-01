import { LevelProgress, SolveXp } from "../api/client";

/**
 * The XP part of the solved dialog: what the solve earned, how far the overall
 * level and the type's mastery are from their next level, and on a level-up a
 * congratulation with the rewards it unlocked.
 */

const XP_COLOR = "#7e57c2";

const KIND_LABELS: Record<string, string> = {
  theme: "Board theme",
  line: "Line style",
  frame: "Level frame",
  title: "Title",
};

function ProgressRow({ label, p, xp }: { label: string; p: LevelProgress; xp: number }) {
  const span = p.nextLevelXp - p.levelStartXp;
  const pct = Math.min(100, Math.round((100 * (xp - p.levelStartXp)) / span));
  const toGo = p.nextLevelXp - xp;
  return (
    <div style={{ marginTop: "0.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", fontSize: "0.85rem", fontVariantNumeric: "tabular-nums" }}>
        <span><strong>{label}</strong> · Lv {p.level}</span>
        <span style={{ color: "#555" }}>{toGo.toLocaleString()} XP to Lv {p.level + 1}</span>
      </div>
      <div style={{ height: 8, borderRadius: 4, backgroundColor: "#eee", overflow: "hidden", marginTop: "0.2rem" }}>
        <div style={{ width: `${pct}%`, height: "100%", backgroundColor: XP_COLOR }} />
      </div>
    </div>
  );
}

export default function SolveXpPanel({ xp }: { xp: SolveXp }) {
  const levelUp = xp.level > xp.previousLevel;
  const masteryUp = xp.type.level > xp.type.previousLevel;
  return (
    <div style={{ marginTop: "1rem", textAlign: "left" }}>
      {(levelUp || masteryUp) && (
        <div style={{
          padding: "0.75rem", marginBottom: "0.75rem", borderRadius: 6, textAlign: "center",
          backgroundColor: "#ede7f6", border: `1px solid ${XP_COLOR}`,
        }}>
          <div style={{ fontSize: "1.1rem", fontWeight: "bold", color: XP_COLOR }}>
            🎉 {levelUp ? `Level up! You reached level ${xp.level}` : "Mastery up!"}
          </div>
          {masteryUp && (
            <div style={{ fontSize: "0.9rem", marginTop: "0.25rem" }}>
              {xp.type.label} mastery reached level {xp.type.level}
            </div>
          )}
          {xp.unlocked.length > 0 && (
            <div style={{ marginTop: "0.5rem", textAlign: "left" }}>
              <div style={{ fontWeight: "bold", fontSize: "0.9rem" }}>Rewards unlocked</div>
              <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem", fontSize: "0.9rem" }}>
                {xp.unlocked.map((c) => (
                  <li key={`${c.kind}/${c.id}`}>
                    {KIND_LABELS[c.kind] ?? c.kind}: <strong>{c.name}</strong>
                  </li>
                ))}
              </ul>
              <div style={{ fontSize: "0.8rem", color: "#555", marginTop: "0.25rem" }}>
                Pick them in your profile's Style tab.
              </div>
            </div>
          )}
        </div>
      )}
      <div style={{ fontWeight: "bold", color: XP_COLOR, fontSize: "1.05rem" }}>
        {xp.earned > 0 ? `+${xp.earned.toLocaleString()} XP` : "No new XP"}
        <span style={{ fontWeight: "normal", color: "#555", fontSize: "0.85rem" }}>
          {xp.earned === 0
            ? " (already solved before)"
            : xp.fromMissions > 0 || (xp.fromCampaigns ?? 0) > 0 || (xp.fromRelays ?? 0) > 0
              ? ` (${[
                  `${xp.fromSolves.toLocaleString()} from the solve`,
                  xp.fromMissions > 0 ? `${xp.fromMissions.toLocaleString()} from missions` : null,
                  (xp.fromCampaigns ?? 0) > 0 ? `${xp.fromCampaigns!.toLocaleString()} from a focus milestone` : null,
                  (xp.fromRelays ?? 0) > 0 ? `${xp.fromRelays!.toLocaleString()} relay bonus` : null,
                ].filter(Boolean).join(", ")})`
              : ""}
        </span>
      </div>
      <ProgressRow label="Level" p={xp} xp={xp.total} />
      <ProgressRow label={`${xp.type.label} mastery`} p={xp.type} xp={xp.type.xp} />
    </div>
  );
}
