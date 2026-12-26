import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listCollections, listPuzzleTypesWithSizes } from "../api/client";
import { AdminStats, computeAdminStats } from "../utils/adminStats";
import { useIsMobile } from "../hooks/useIsMobile";
import { cardStyle, errorStyle } from "../styles/admin";

const fmt = (n: number) => n.toLocaleString();
const pct = (share: number) => `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`;

const tileValue: React.CSSProperties = { fontSize: "2rem", fontWeight: 600, lineHeight: 1.1 };
const tileLabel: React.CSSProperties = { fontSize: "0.85rem", color: "#666", marginBottom: "0.25rem" };
const subRow: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  gap: "0.75rem",
  fontSize: "0.85rem",
  padding: "0.2rem 0",
};

function Tile({ label, value, children }: { label: string; value: number; children?: React.ReactNode }) {
  return (
    <div style={{ ...cardStyle, padding: "1rem", marginBottom: 0 }}>
      <div style={tileLabel}>{label}</div>
      <div style={tileValue}>{fmt(value)}</div>
      {children && <div style={{ marginTop: "0.75rem", borderTop: "1px solid #eee", paddingTop: "0.5rem" }}>{children}</div>}
    </div>
  );
}

function Row({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div style={subRow}>
      <span style={{ color: "#444" }}>{label}</span>
      <span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
}

/** Admin dashboard: platform content at a glance (questions, types, collections). */
export default function AdminDashboard() {
  const isMobile = useIsMobile();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([listPuzzleTypesWithSizes(), listCollections()])
      .then(([pt, c]) => setStats(computeAdminStats(pt.puzzleTypes, c.collections, c.uncollectedCount, pt.sizeCounts)))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Failed to load"));
  }, []);

  return (
    <div>
      <p><Link to="/admin">← Admin</Link></p>
      <h1>Dashboard</h1>
      {error && <p style={errorStyle}>{error}</p>}
      {!stats && !error && <p>Loading...</p>}
      {stats && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)",
            gap: "1rem",
            alignItems: "start",
          }}
        >
          <Tile label="Questions" value={stats.questionCount}>
            <div style={{ ...tileLabel, marginBottom: 0 }}>Top types</div>
            {stats.topTypes.map((t, i) => (
              <Row
                key={t.type.id}
                label={`${i + 1}. ${t.type.name}`}
                value={<>{fmt(t.count)} <span style={{ color: "#888" }}>({pct(t.share)})</span></>}
              />
            ))}
            {stats.sizeCounts && (
              <>
                <Row label="BIG" value={fmt(stats.sizeCounts.big)} />
                <Row label="GIANT" value={fmt(stats.sizeCounts.giant)} />
              </>
            )}
            <Row label="Not in a collection" value={fmt(stats.uncollectedCount)} />
          </Tile>
          <Tile label="Puzzle types" value={stats.typeCount}>
            <Row label="With questions" value={fmt(stats.typesWithQuestions)} />
            <Row label="Without questions" value={fmt(stats.typeCount - stats.typesWithQuestions)} />
            <Row label="Incubating" value={fmt(stats.incubatingTypeCount)} />
          </Tile>
          <Tile label="Collections" value={stats.collectionCount}>
            <Row label="Sealed" value={fmt(stats.sealedCollectionCount)} />
            <Row label="Open" value={fmt(stats.collectionCount - stats.sealedCollectionCount)} />
            <Row label="Questions in sealed" value={fmt(stats.sealedQuestionCount)} />
            <Row label="Empty" value={fmt(stats.emptyCollectionCount)} />
          </Tile>
        </div>
      )}
    </div>
  );
}
