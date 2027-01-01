import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  createAttempt,
  getAttemptSnapshot,
  formatProjectedFinish,
  getFocus,
  getMissions,
  nextMilestone,
  getXp,
  Focus,
  LevelProgress,
  MissionPeriod,
  MissionsResponse,
  PlayerXp,
  refreshMission,
  getProfile,
  getPuzzle,
  listAttempts,
  Mission,
  ProfileAchievement,
  ProfileAchievementSeries,
  ShelfBook,
  ProfileCollectionRow,
  ProfileQuestionStat,
} from "../api/client";
import { extractAnswer } from "../extractors";
import { PuzzleDefinition } from "../types/puzzle";
import CosmeticsPanel, { dropLockedChoices, LevelBadge, useCosmetics } from "../components/CosmeticsPanel";
import ActivityHeatmap from "../components/ActivityHeatmap";
import AchievementsPanel from "../components/AchievementsPanel";

const HARDCODED_PLAYER_ID = 1;

/** Inner tabs of the Profile page; the choice is kept in ?tab= so Back returns to it. */
const PROFILE_TABS = [
  { id: "missions", label: "Missions" },
  { id: "player", label: "Player" },
  { id: "achievements", label: "Achievements" },
  { id: "style", label: "Style" },
] as const;
type ProfileTab = (typeof PROFILE_TABS)[number]["id"];

interface CollectionGroup {
  collectionId: number;
  collectionName: string;
  totalSolved: number;
  totalCount: number;
  types: { typeName: string; typeJpLabel: string; solved: number; total: number }[];
}

function groupCollectionStats(rows: ProfileCollectionRow[]): CollectionGroup[] {
  const map = new Map<number, CollectionGroup>();
  for (const row of rows) {
    let group = map.get(row.collectionId);
    if (!group) {
      group = {
        collectionId: row.collectionId,
        collectionName: row.collectionName,
        totalSolved: 0,
        totalCount: 0,
        types: [],
      };
      map.set(row.collectionId, group);
    }
    group.totalSolved += row.solved;
    group.totalCount += row.total;
    group.types.push({ typeName: row.typeName, typeJpLabel: row.typeJpLabel, solved: row.solved, total: row.total });
  }
  return Array.from(map.values());
}

export default function Profile() {
  const [playerName, setPlayerName] = useState<string>("");
  const [questionStats, setQuestionStats] = useState<ProfileQuestionStat[]>([]);
  const [collectionGroups, setCollectionGroups] = useState<CollectionGroup[]>([]);
  const [achievements, setAchievements] = useState<ProfileAchievement[]>([]);
  const [achievementSeries, setAchievementSeries] = useState<ProfileAchievementSeries[]>([]);
  const [bookshelf, setBookshelf] = useState<ShelfBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missions, setMissions] = useState<Mission[] | null>(null);
  const [missionsError, setMissionsError] = useState<string | null>(null);
  const [setBonusXp, setSetBonusXp] = useState<Record<MissionPeriod, number> | null>(null);
  const [focus, setFocus] = useState<Focus | null | undefined>(undefined);
  const [xp, setXp] = useState<PlayerXp | null>(null);
  const [xpError, setXpError] = useState<string | null>(null);
  const cosmetics = useCosmetics();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: ProfileTab = PROFILE_TABS.some((t) => t.id === tabParam) ? (tabParam as ProfileTab) : "missions";

  const onMissions = (res: MissionsResponse) => {
    setMissions(res.missions);
    setSetBonusXp(res.setBonusXp);
  };

  useEffect(() => {
    // The focus line is extra: missions show without it.
    getFocus(HARDCODED_PLAYER_ID).then((res) => setFocus(res.focus)).catch(() => setFocus(null));
    // Missions first: loading them settles completions that XP then counts.
    getMissions(HARDCODED_PLAYER_ID)
      .then(onMissions)
      .catch((err) => setMissionsError(err.message))
      .finally(() =>
        getXp(HARDCODED_PLAYER_ID)
          .then((res) => {
            dropLockedChoices(res.cosmetics);
            setXp(res);
          })
          .catch((err) => setXpError(err.message))
      );
  }, []);

  useEffect(() => {
    getProfile(HARDCODED_PLAYER_ID)
      .then((res) => {
        setPlayerName(res.player.name);
        setQuestionStats(res.questionStats);
        setCollectionGroups(groupCollectionStats(res.collectionStats));
        setAchievements(res.achievements);
        setAchievementSeries(res.achievementSeries ?? []);
        setBookshelf(res.bookshelf ?? []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p>Loading profile...</p>;
  if (error) return <p style={{ color: "red" }}>Error: {error}</p>;

  const chosenTitle = cosmetics.title;
  const titleName = xp?.cosmetics.find((c) => c.kind === "title" && c.id === chosenTitle && c.unlocked && c.id !== "none")?.name;
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const solvedCount = questionStats.reduce((n, s) => n + Number(s.solved), 0);
  const triedCount = questionStats.reduce((n, s) => n + Number(s.tried), 0);

  return (
    <div>
      <h1>
        {playerName}
        {titleName && <span style={{ fontSize: "1rem", fontWeight: 600, color: XP_COLOR, marginLeft: "0.75rem" }}>{titleName}</span>}
      </h1>

      <LevelSection xp={xp} error={xpError} />

      <div role="tablist" style={{ display: "flex", gap: "0.25rem", borderBottom: "1px solid #ddd", marginBottom: "1rem" }}>
        {PROFILE_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setSearchParams(t.id === "missions" ? {} : { tab: t.id }, { replace: true })}
            style={{
              padding: "0.5rem 1rem",
              border: "none",
              borderBottom: `3px solid ${tab === t.id ? "#2196f3" : "transparent"}`,
              background: "none",
              fontWeight: tab === t.id ? 700 : 400,
              color: tab === t.id ? "#000" : "#666",
              cursor: "pointer",
              marginBottom: -1,
            }}
          >
            {t.id === "achievements" ? `${t.label} (${unlockedCount} / ${achievements.length})` : t.label}
          </button>
        ))}
      </div>

      {tab === "missions" && (
        <>
          <FocusLine focus={focus} />
          <MissionsSection missions={missions} error={missionsError} onMissions={onMissions} setBonusXp={setBonusXp} />
        </>
      )}

      {tab === "player" && (<>
      <MasterySection xp={xp} />

      <p style={{ fontSize: "1.1rem" }}>
        <strong>{solvedCount}</strong> puzzles solved
        <span style={{ color: "#666" }}> · {triedCount} tried, unsolved</span>
      </p>

      <Bookshelf books={bookshelf} />

      <h2>Activity</h2>
      <ActivityHeatmap
        player={HARDCODED_PLAYER_ID}
        typeLabels={Object.fromEntries(questionStats.map((s) => [s.typeId, s.typeJpLabel]))}
      />
      </>)}

      {tab === "style" && <CosmeticsPanel xp={xp} error={xpError} />}

      {tab === "achievements" && (
        <AchievementsPanel achievements={achievements} series={achievementSeries} />
      )}

      {tab === "player" && (<>
      <h2>Question Stats</h2>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr>
            <th style={thStyle}>Puzzle Type</th>
            <th style={thStyle}>Solved</th>
            <th style={thStyle}>Tried (unsolved)</th>
            <th style={thStyle}>Total</th>
          </tr>
        </thead>
        <tbody>
          {questionStats.map((s) => (
            <tr key={s.typeId}>
              <td style={tdStyle}>{s.typeJpLabel}</td>
              <td style={tdStyle}>{s.solved}</td>
              <td style={tdStyle}>{s.tried}</td>
              <td style={tdStyle}>{s.total}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Collection Stats</h2>
      {collectionGroups.length === 0 ? (
        <p style={{ color: "#666" }}>No collections found.</p>
      ) : (
        collectionGroups.map((cg) => (
          <div key={cg.collectionId} style={{ marginBottom: "1.5rem" }}>
            <h3 style={{ marginBottom: "0.25rem" }}>
              {cg.collectionName}{" "}
              <span style={{ fontWeight: "normal", fontSize: "0.9rem", color: "#555" }}>
                ({cg.totalSolved} / {cg.totalCount})
              </span>
            </h3>
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  <th style={thStyle}>Type</th>
                  <th style={thStyle}>Progress</th>
                </tr>
              </thead>
              <tbody>
                {cg.types.map((t) => (
                  <tr key={t.typeName}>
                    <td style={tdStyle}>{t.typeJpLabel}</td>
                    <td style={tdStyle}>{t.solved} / {t.total}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      )}
      </>)}
    </div>
  );
}

const PERIOD_LABELS: Record<string, string> = {
  day: "Today",
  week: "This week",
  month: "This month",
};

const SIZE_COLORS: Record<string, string> = { BIG: "#ef6c00", GIANT: "#c62828" };

/** "3 h left" / "2 d left" until a mission's period ends. */
function timeLeft(endsAt: string): string {
  const ms = Date.parse(endsAt) - Date.now();
  if (ms <= 0) return "ended";
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return `${Math.max(1, Math.floor(ms / 60_000))} min left`;
  if (h < 48) return `${h} h left`;
  return `${Math.floor(h / 24)} d left`;
}

/**
 * Open an assigned mission puzzle: resume its latest attempt, else start one.
 * Same as Home's New Attempt / Load Attempt.
 */
async function openMissionPuzzle(questionId: string, navigate: ReturnType<typeof useNavigate>) {
  const { attempts } = await listAttempts(HARDCODED_PLAYER_ID, questionId);
  const latest = [...attempts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (latest) {
    const { snapshot } = await getAttemptSnapshot(latest.id);
    navigate(`/play/${questionId}?attempt=${latest.id}`, {
      state: {
        currentAnswer: typeof snapshot.currentAnswer === "string"
          ? JSON.parse(snapshot.currentAnswer)
          : snapshot.currentAnswer,
        elapsedSeconds: snapshot.elapsedSeconds,
      },
    });
    return;
  }
  const { puzzle } = await getPuzzle(questionId);
  const result = await createAttempt({
    player: HARDCODED_PLAYER_ID,
    question: questionId,
    initialAnswer: extractAnswer(puzzle as PuzzleDefinition, {}),
  });
  navigate(`/play/${questionId}?attempt=${result.attemptId}`);
}

const XP_COLOR = "#7e57c2";

function LevelBar({ p, xp, height = 10 }: { p: LevelProgress; xp: number; height?: number }) {
  const pct = Math.min(100, Math.round((100 * (xp - p.levelStartXp)) / (p.nextLevelXp - p.levelStartXp)));
  return (
    <div style={{ height, borderRadius: height / 2, backgroundColor: "#eee", overflow: "hidden" }}>
      <div style={{ width: `${pct}%`, height: "100%", backgroundColor: XP_COLOR }} />
    </div>
  );
}

function LevelSection({ xp, error }: { xp: PlayerXp | null; error: string | null }) {
  const { frame: chosenFrame } = useCosmetics();
  if (error) return <p style={{ color: "red" }}>Couldn't load XP: {error}</p>;
  if (xp === null) return <p style={{ color: "#666" }}>Loading level...</p>;
  // A choice saved on this device that isn't unlocked (any more) isn't shown.
  const frameUnlocked = xp.cosmetics.some((c) => c.kind === "frame" && c.id === chosenFrame && c.unlocked);
  const frame = frameUnlocked ? chosenFrame : "none";
  return (
    <div style={{
      display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap",
      padding: "0.75rem 1rem", border: `1px solid ${XP_COLOR}`, borderRadius: 8, marginBottom: "1rem",
    }}>
      <LevelBadge level={xp.level} frame={frame} />
      <div style={{ flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: "0.3rem" }}>
        <LevelBar p={xp} xp={xp.total} />
        <div style={{ fontSize: "0.85rem", color: "#555", fontVariantNumeric: "tabular-nums" }}>
          {(xp.total - xp.levelStartXp).toLocaleString()} / {(xp.nextLevelXp - xp.levelStartXp).toLocaleString()} XP to level {xp.level + 1}
          {" · "}{xp.total.toLocaleString()} XP total
          <span style={{ color: "#888" }}>
            {" "}(XP from solves {xp.fromSolves.toLocaleString()}, missions {xp.fromMissions.toLocaleString()}, set bonuses {xp.fromSetBonuses.toLocaleString()}
            {(xp.fromCampaigns ?? 0) > 0 && `, focus milestones ${xp.fromCampaigns!.toLocaleString()}`}
            {(xp.fromRelays ?? 0) > 0 && `, relays ${xp.fromRelays!.toLocaleString()}`})
          </span>
        </div>
      </div>
    </div>
  );
}

function MasterySection({ xp }: { xp: PlayerXp | null }) {
  if (xp === null || xp.mastery.length === 0) return null;
  return (
    <>
      <h2>Mastery</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "0.6rem", marginBottom: "1.5rem" }}>
        {xp.mastery.map((m) => (
          <div key={m.typeId} style={{ padding: "0.5rem 0.75rem", border: "1px solid #ddd", borderRadius: 8, display: "flex", flexDirection: "column", gap: "0.3rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", alignItems: "baseline" }}>
              <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.label}</strong>
              <span style={{ color: XP_COLOR, fontWeight: 700, whiteSpace: "nowrap" }}>Lv {m.level}</span>
            </div>
            <LevelBar p={m} xp={m.xp} height={6} />
            <div style={{ fontSize: "0.78rem", color: "#888", fontVariantNumeric: "tabular-nums" }}>
              {m.xp.toLocaleString()} XP · {m.solved} solved
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** The focus collection above the missions: progress, or how to pick one. */
/**
 * Every sealed collection's cover: grey until finished (past completions count),
 * the focus book in progress, a ★ on books finished as the focus.
 */
function Bookshelf({ books }: { books: ShelfBook[] }) {
  if (books.length === 0) return null;
  const finished = books.filter((b) => b.finished).length;
  return (
    <>
      <h2>
        Bookshelf <span style={{ fontWeight: "normal", fontSize: "0.9rem", color: "#555" }}>({finished} / {books.length} finished)</span>
      </h2>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
        {books.map((b) => {
          const pct = b.total > 0 ? Math.round((b.solved / b.total) * 100) : 0;
          const status = b.finished
            ? b.campaignCompleted ? "Finished as your focus" : "Finished"
            : b.focus ? `Your focus: ${b.solved} / ${b.total}` : `${b.solved} / ${b.total}`;
          return (
            <Link
              key={b.collectionId}
              to="/"
              title={`${b.name}${b.publisher ? ` (${b.publisher})` : ""} · ${status}`}
              style={{ width: 72, textDecoration: "none", color: "inherit", fontSize: "0.7rem" }}
            >
              <div
                style={{
                  position: "relative", width: 72, height: 100, borderRadius: 4, overflow: "hidden",
                  background: "#eee", border: b.focus ? "2px solid #f0b429" : "1px solid #ddd",
                  filter: b.finished || b.focus ? "none" : "grayscale(1)", opacity: b.finished || b.focus ? 1 : 0.55,
                }}
              >
                {b.coverSrc
                  ? <img src={b.coverSrc} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : <div style={{ padding: 4, fontSize: "0.65rem", color: "#555" }}>{b.name}</div>}
                {b.campaignCompleted && (
                  <span style={{ position: "absolute", top: 2, right: 2, background: "#f0b429", color: "#fff", borderRadius: 8, padding: "0 4px" }}>★</span>
                )}
                {!b.finished && (
                  <div style={{ position: "absolute", left: 0, bottom: 0, height: 4, width: `${pct}%`, background: b.focus ? "#f0b429" : "#888" }} />
                )}
              </div>
              <div style={{ marginTop: 2, color: b.finished ? "#222" : "#777", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {b.finished ? "✓ " : `${pct}% `}{b.name}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

function FocusLine({ focus }: { focus: Focus | null | undefined }) {
  const box: React.CSSProperties = {
    margin: "0 0 1rem", padding: "0.6rem 0.8rem", borderRadius: 6, fontSize: "0.9rem",
    background: "#fffaf0", border: "1px solid #f0d48a",
  };
  if (focus === undefined) return null;
  if (focus === null || focus.status !== "active") {
    return (
      <div style={box}>
        {focus?.status === "completed" && <strong>🎉 You finished {focus.name}! </strong>}
        {focus?.status === "completed" ? "Pick" : "No focus collection yet. Pick"} a sealed collection on{" "}
        <Link to="/">Home</Link> (★ Make this my focus) to get extra missions from it.
      </div>
    );
  }
  const pct = focus.total > 0 ? Math.round((focus.solved / focus.total) * 100) : 0;
  const next = nextMilestone(focus);
  return (
    <div style={box}>
      <strong>★ Focus: {focus.name}</strong>
      <span style={{ marginLeft: "0.75rem", color: "#555" }}>
        {focus.solved} / {focus.total} solved ({pct}%) · since {new Date(focus.startedAt).toLocaleDateString()}
        {focus.giant && " · one puzzle a week"}
      </span>
      <div style={{ marginTop: "0.3rem", color: "#555", fontSize: "0.85rem" }}>
        {next
          ? <>Next milestone: {next.percent}% at {next.count} solved, {next.count - focus.solved} to go <span style={{ color: XP_COLOR }}>(+{next.xp.toLocaleString()} XP)</span></>
          : "Every milestone reached"}
        {" · "}
        {focus.projectedFinish ? `at this pace: ${formatProjectedFinish(focus.projectedFinish)}` : "finish date: a few more days and solves to tell"}
      </div>
    </div>
  );
}

function MissionsSection({ missions, error, onMissions, setBonusXp }: {
  missions: Mission[] | null;
  error: string | null;
  onMissions: (res: MissionsResponse) => void;
  setBonusXp: Record<MissionPeriod, number> | null;
}) {
  const navigate = useNavigate();
  const [openError, setOpenError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState<number | null>(null);

  const refresh = (m: Mission) => {
    if (!window.confirm(`Swap "${m.description}" for another? You get one swap per period.`)) return;
    setOpenError(null);
    setRefreshing(m.id);
    refreshMission(HARDCODED_PLAYER_ID, m.id)
      .then(onMissions)
      .catch((e) => setOpenError(e.message))
      .finally(() => setRefreshing(null));
  };

  if (error) return <p style={{ color: "red" }}>Couldn't load missions: {error}</p>;
  if (missions === null) return <p style={{ color: "#666" }}>Loading missions...</p>;
  if (missions.length === 0) return <p style={{ color: "#666" }}>No missions right now.</p>;

  const periods = ["day", "week", "month"].filter((p) => missions.some((m) => m.period === p));
  return (
    <>
      {openError && <p style={{ color: "red" }}>{openError}</p>}
      {periods.map((period) => {
        const group = missions.filter((m) => m.period === period);
        const done = group.filter((m) => m.completed).length;
        // The set bonus needs the normal missions only, not the focus collection's extras.
        const normal = group.filter((m) => !m.extra);
        const setDone = normal.every((m) => m.completed);
        return (
          <div key={period} style={{ marginBottom: "1.25rem" }}>
            <h3 style={{ margin: "0 0 0.5rem", display: "flex", gap: "0.75rem", alignItems: "baseline" }}>
              {PERIOD_LABELS[period]}
              <span style={{ fontWeight: "normal", fontSize: "0.85rem", color: "#888" }}>
                {done} / {group.length} done · {timeLeft(group[0].endsAt)}
              </span>
              {setBonusXp && normal.length > 0 && (
                <span style={{ fontWeight: "normal", fontSize: "0.85rem", color: setDone ? "#4caf50" : XP_COLOR }}>
                  {setDone ? "✓ " : ""}{normal.length < group.length ? "all normal missions" : "all"} done: +{setBonusXp[period as MissionPeriod]} XP
                </span>
              )}
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "0.75rem" }}>
              {group.map((m) => {
                // Assigned puzzles show how far the player has got on the board,
                // not 0 / 1; counted missions show their count.
                const fraction = m.puzzleProgress != null ? m.puzzleProgress : m.target > 0 ? m.progress / m.target : 0;
                // Focus collection missions wear the focus amber; the stripe and ★ stay once completed.
                const fromFocus = m.collectionId != null;
                const typeLink = `/?type=${m.typeId}${fromFocus ? `&collection=${m.collectionId}` : ""}`;
                const edge = `1px solid ${m.completed ? "#4caf50" : fromFocus ? "#f0d48a" : "#ddd"}`;
                return (
                <div key={m.id} style={{
                  padding: "0.75rem",
                  borderTop: edge,
                  borderRight: edge,
                  borderBottom: edge,
                  borderLeft: fromFocus ? "5px solid #f0b429" : edge,
                  borderRadius: 8,
                  backgroundColor: m.completed ? "#f1f8e9" : fromFocus ? "#fffaf0" : "#fff",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.4rem",
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontWeight: 600 }}>
                    {fromFocus && <span title="From your focus collection" style={{ color: "#f0b429" }}>★</span>}
                    {m.size && (
                      <span style={{
                        fontSize: "0.7rem",
                        fontWeight: 700,
                        color: "#fff",
                        backgroundColor: SIZE_COLORS[m.size] ?? "#888",
                        borderRadius: 4,
                        padding: "0.05rem 0.35rem",
                      }}>{m.size}</span>
                    )}
                    {m.kind === "solve_type" && m.typeId != null ? (
                      <a
                        href={typeLink}
                        title={fromFocus ? "Browse this type's puzzles in the collection" : "Browse this type's puzzles"}
                        onClick={(e) => { e.preventDefault(); navigate(typeLink); }}
                      >
                        {m.description}
                      </a>
                    ) : (
                      <span>{m.description}</span>
                    )}
                    <span style={{
                      marginLeft: "auto",
                      fontSize: "0.8rem",
                      whiteSpace: "nowrap",
                      color: m.completed ? "#4caf50" : XP_COLOR,
                    }}>
                      {m.completed ? "✓ " : ""}+{m.xp} XP
                    </span>
                    {m.refreshable && (
                      <button
                        title="Swap for another (once per period)"
                        disabled={refreshing !== null}
                        onClick={() => refresh(m)}
                        style={{ padding: "0 0.4rem" }}
                      >
                        {refreshing === m.id ? "…" : "↻"}
                      </button>
                    )}
                  </div>
                  {m.questionTitle && (
                    <div style={{ fontSize: "0.85rem", color: "#555" }}>{m.questionTitle}</div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <div style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: "#eee", overflow: "hidden" }}>
                      <div style={{
                        width: `${Math.round(100 * fraction)}%`,
                        height: "100%",
                        backgroundColor: m.completed ? "#4caf50" : "#2196f3",
                      }} />
                    </div>
                    <span style={{ fontSize: "0.85rem", color: "#555", fontVariantNumeric: "tabular-nums" }}>
                      {m.puzzleProgress != null ? `${Math.floor(100 * m.puzzleProgress)}%` : `${m.progress} / ${m.target}`}
                    </span>
                    {m.questionId && !m.completed && (
                      <button
                        onClick={() => {
                          setOpenError(null);
                          openMissionPuzzle(m.questionId!, navigate).catch((e) => setOpenError(`Couldn't open the puzzle: ${e.message}`));
                        }}
                      >
                        Play
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}

const thStyle: React.CSSProperties = {
  textAlign: "left",
  borderBottom: "2px solid #ddd",
  padding: "0.5rem",
};

const tdStyle: React.CSSProperties = {
  padding: "0.5rem",
  borderBottom: "1px solid #eee",
};
