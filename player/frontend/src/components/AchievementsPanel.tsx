import { useState } from "react";
import type { ProfileAchievement, ProfileAchievementSeries } from "../api/client";
import { AchievementSection, foldAchievements, SeriesRow } from "../utils/achievementFolding";

const CATEGORY_COLORS: Record<string, string> = {
  total: "#ffc107",
  diversity: "#2196f3",
  type: "#4caf50",
  difficulty: "#f44336",
  collection: "#9c27b0",
  relay: "#ff7043",
};

/** The Profile page's Achievements tab: one folded row per series, by category. */
export default function AchievementsPanel({
  achievements,
  series,
}: {
  achievements: ProfileAchievement[];
  series: ProfileAchievementSeries[];
}) {
  const sections = foldAchievements(achievements, series);
  return (
    <div style={{ marginBottom: "2rem" }}>
      {sections.map((s) => (
        <Section key={s.category} section={s} />
      ))}
    </div>
  );
}

function Section({ section }: { section: AchievementSection }) {
  // Per type is long (8 levels for every puzzle type): closed until asked for.
  const [open, setOpen] = useState(section.category !== "type");
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <section style={{ marginBottom: "1.25rem" }}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        style={{ display: "flex", alignItems: "baseline", gap: "0.5rem", width: "100%", padding: "0.25rem 0", border: "none", background: "none", cursor: "pointer", textAlign: "left" }}
      >
        <span style={{ width: "1rem", color: "#888" }}>{open ? "▾" : "▸"}</span>
        <h3 style={{ margin: 0, fontSize: "1.1rem" }}>{section.label}</h3>
        <span style={{ color: "#888", fontSize: "0.9rem" }}>
          {section.unlocked} / {section.total}
        </span>
      </button>
      {open && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "0.75rem", marginTop: "0.5rem" }}>
            {section.rows.map((r) => (
              <SeriesCard
                key={r.id}
                row={r}
                expanded={expanded === r.id}
                onToggle={() => setExpanded((e) => (e === r.id ? null : r.id))}
              />
            ))}
          </div>
          {section.notStarted.length > 0 && (
            <p style={{ color: "#888", fontSize: "0.85rem", margin: "0.75rem 0 0" }}>
              {section.notStarted.length} type{section.notStarted.length > 1 ? "s" : ""} not started:{" "}
              {section.notStarted.map((r) => r.name).join(", ")}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function SeriesCard({ row, expanded, onToggle }: { row: SeriesRow; expanded: boolean; onToggle: () => void }) {
  const color = CATEGORY_COLORS[row.category] ?? "#a5d6a7";
  const lit = row.reached > 0;
  const single = row.levels.length === 1;
  const shown = row.current ?? row.levels[0];
  const target = row.next?.threshold ?? null;
  const pct = target ? Math.min(100, (row.progress / target) * 100) : 100;
  return (
    <div
      style={{
        gridColumn: expanded ? "1 / -1" : undefined,
        border: "1px solid",
        borderColor: lit ? color : "#ddd",
        borderRadius: 8,
        backgroundColor: lit ? "#fff" : "#fafafa",
      }}
    >
      <button
        onClick={single ? undefined : onToggle}
        aria-expanded={single ? undefined : expanded}
        style={{ display: "flex", gap: "0.75rem", alignItems: "center", width: "100%", padding: "0.75rem", border: "none", background: "none", textAlign: "left", cursor: single ? "default" : "pointer", font: "inherit", color: "inherit" }}
      >
        <Badge icon={shown.icon} lit={lit} color={color} />
        <div style={{ minWidth: 0, flex: 1, opacity: lit ? 1 : 0.6 }}>
          <strong>{single ? shown.name : row.name}</strong>
          <div style={{ fontSize: "0.85rem", color: "#555" }}>
            {single
              ? shown.description
              : `Level ${row.reached} of ${row.levels.length}${row.current ? ` · ${row.current.name}` : ""}`}
          </div>
          {single && shown.unlockedAt ? (
            <div style={{ fontSize: "0.8rem", color: "#888", marginTop: "0.15rem" }}>
              Unlocked: {new Date(shown.unlockedAt).toLocaleDateString()}
            </div>
          ) : (
            <ProgressBar pct={pct} color={color} label={target ? `${row.progress} / ${target}` : "Complete"} />
          )}
        </div>
        {!single && <span style={{ color: "#888" }}>{expanded ? "▾" : "▸"}</span>}
      </button>
      {expanded && (
        <ol style={{ listStyle: "none", margin: 0, padding: "0 0.75rem 0.75rem", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "0.5rem" }}>
          {row.levels.map((l) => (
            <li key={l.id} style={{ display: "flex", gap: "0.5rem", alignItems: "center", opacity: l.unlocked ? 1 : 0.5 }}>
              <span style={{ fontSize: "1.25rem", filter: l.unlocked ? "none" : "grayscale(1)" }}>{l.icon}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>
                  Level {l.tier} · {l.name}
                </div>
                <div style={{ fontSize: "0.8rem", color: "#666" }}>
                  {l.description}
                  {l.unlockedAt
                    ? ` · ${new Date(l.unlockedAt).toLocaleDateString()}`
                    : ` · ${Math.min(row.progress, l.threshold)} / ${l.threshold}`}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Badge({ icon, lit, color }: { icon: string; lit: boolean; color: string }) {
  return (
    <div
      style={{
        width: 48,
        height: 48,
        borderRadius: "50%",
        border: `3px solid ${lit ? color : "#ccc"}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "1.5rem",
        filter: lit ? "none" : "grayscale(1)",
        flexShrink: 0,
      }}
    >
      {icon}
    </div>
  );
}

function ProgressBar({ pct, color, label }: { pct: number; color: string; label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.35rem" }}>
      <div style={{ flex: 1, height: 6, backgroundColor: "#e0e0e0", borderRadius: 3, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", backgroundColor: color }} />
      </div>
      <span style={{ fontSize: "0.75rem", color: "#666", fontFamily: "monospace", whiteSpace: "nowrap" }}>{label}</span>
    </div>
  );
}
