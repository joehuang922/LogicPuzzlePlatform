import { useEffect, useMemo, useState, useRef, useCallback, useImperativeHandle, forwardRef } from "react";
import { useParams, useLocation, useSearchParams, useNavigate, Link } from "react-router-dom";
import { unlockTitle } from "../utils/achievementFolding";
import { getPuzzle, listPuzzleTypes, saveSnapshot, listSnapshots, getSnapshotById, createAttempt, SnapshotSummary, AchievementUnlock, SolveXp, Puzzle, RelayGroup } from "../api/client";
import { loadRelayContext, RelayPlayContext } from "../api/relayContext";
import { RelayCellsContext, RelayCellsValue } from "../components/RelayCellLayer";
import RelayCelebration from "../components/RelayCelebration";
import { completedBy, lockMessage, lockOf, relayCellsOf, relayName, takersOf } from "../utils/relayPlay";
import { cellDigit } from "../utils/relay";
import SolveXpPanel from "../components/SolveXpPanel";
import { PuzzleDefinition } from "../types/puzzle";
import PuzzleBoard from "../components/PuzzleBoard";
import RuleInfo from "../components/RuleInfo";
import { DIFFICULTY_LABELS } from "../constants";
import { extractAnswer } from "../extractors";
import { computeProgress } from "../progress";
import { useIsMobile } from "../hooks/useIsMobile";
import { BoardUiMemoryProvider } from "../hooks/useBoardUiState";
import ZoomFrame from "../components/ZoomFrame";
import { MoveHistory, sameValues, type Values } from "../utils/moveHistory";
import { matchesSolution } from "../utils/solutionCheck";

const PLAYER_ID = 1;

/** Whether this puzzle's carried digits have been shown arriving (once per browser). */
const ARRIVED_KEY = (id: string) => `relay.arrived.${id}`;
function takeArrival(id: string): boolean {
  try {
    if (localStorage.getItem(ARRIVED_KEY(id))) return false;
    localStorage.setItem(ARRIVED_KEY(id), "1");
    return true;
  } catch {
    return false;
  }
}

/** A question the solve just unlocked in a relay, and what it carried there. */
interface RelayNext {
  puzzle: Puzzle;
  carried: { label: string; digit: number | undefined }[];
}

function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface TimerHandle {
  getElapsed: () => number;
  stop: () => void;
}

const Timer = forwardRef<TimerHandle, { startOffset?: number; resetKey?: number }>(
  function Timer({ startOffset = 0, resetKey }, ref) {
    const [elapsed, setElapsed] = useState(startOffset);
    const startRef = useRef(Date.now() - startOffset * 1000);
    const [stopped, setStopped] = useState(false);

    useEffect(() => {
      startRef.current = Date.now() - startOffset * 1000;
      setElapsed(startOffset);
      setStopped(false);
    }, [startOffset, resetKey]);

    useImperativeHandle(ref, () => ({
      getElapsed: () => Math.floor((Date.now() - startRef.current) / 1000),
      stop: () => setStopped(true),
    }));

    useEffect(() => {
      if (stopped) return;
      const interval = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startRef.current) / 1000));
      }, 1000);
      return () => clearInterval(interval);
    }, [resetKey, stopped]);

    const hours = Math.floor(elapsed / 3600);
    const minutes = Math.floor((elapsed % 3600) / 60);
    const seconds = elapsed % 60;
    const display = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

    return (
      <span style={{ fontFamily: "monospace", fontSize: "1.1rem", padding: "0.25rem 0.5rem", background: "#f5f5f5", borderRadius: 4, border: "1px solid #ddd" }}>
        {display}
      </span>
    );
  }
);

export default function Play() {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const attemptId = searchParams.get("attempt");

  const [puzzle, setPuzzle] = useState<PuzzleDefinition | null>(null);
  const [loading, setLoading] = useState(true);
  // The type's rule text, for the info popup beside the type badge.
  const [typeRule, setTypeRule] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const navState = location.state as { currentAnswer?: Record<string, unknown>; elapsedSeconds?: number } | null;
  const [currentAnswer, setCurrentAnswer] = useState<Record<string, unknown> | null>(navState?.currentAnswer ?? null);
  const [timerOffset, setTimerOffset] = useState(navState?.elapsedSeconds ?? 0);
  const [boardKey, setBoardKey] = useState(0);

  const [showLoadDialog, setShowLoadDialog] = useState(false);
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [snapshotsLoading, setSnapshotsLoading] = useState(false);
  const [showCongratsDialog, setShowCongratsDialog] = useState(false);
  const [finalTime, setFinalTime] = useState(0);
  const [newAchievements, setNewAchievements] = useState<AchievementUnlock[]>([]);
  const [solveXp, setSolveXp] = useState<SolveXp | null>(null);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [savingSolve, setSavingSolve] = useState(false);
  const [progress, setProgress] = useState(0);
  const [debugOpen, setDebugOpen] = useState(false);
  const [debugJson, setDebugJson] = useState("");
  const [liveValidate, setLiveValidate] = useState(false);

  // Relay play (docs/relay/relay.md, Phase 4): undefined while loading, null outside a relay.
  const [relay, setRelay] = useState<RelayPlayContext | null | undefined>(undefined);
  const [relayArriving, setRelayArriving] = useState(false);
  const [relayDone, setRelayDone] = useState<RelayGroup | null>(null);
  const [relayNext, setRelayNext] = useState<RelayNext[]>([]);

  const timerRef = useRef<TimerHandle>(null);
  const userValuesRef = useRef<Record<string, number>>({});
  const completedRef = useRef(false);
  // The finished board as solved: a retry saves this, not whatever the player has
  // since changed on the board.
  const solveRef = useRef<Parameters<typeof saveSnapshot>[1] | null>(null);

  // Reverse (undo/redo) history for every puzzle type, the web twin of the Android
  // play screen's: one tap, key press or whole drag is one step, a fresh move drops
  // the redo future, capped at 100 moves. Boards own their cell state (seeded once
  // from an answer), so a step is restored by remounting the board on the restored
  // answer (restoreKey); toggles a board keeps in useBoardUiState survive that.
  const historyRef = useRef(new MoveHistory(100));
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [restoreKey, setRestoreKey] = useState(0);
  const [restoredValues, setRestoredValues] = useState<Values | null>(null);
  // Every board reports its values when it mounts; that first report is the
  // baseline of a fresh/remounted board, not a move.
  const baselinePendingRef = useRef(true);
  // Ends a pointer gesture's step once the board has reported its last change.
  const strokeIdRef = useRef(0);
  const boardUiMemory = useMemo(() => new Map<string, unknown>(), [id]);

  // "On track" check against the stored solution (utils/solutionCheck). Off by
  // default: it spoils the solve, so the player opts in when hunting a mistake.
  // Hidden when the puzzle has no stored solution (an empty board always agrees with
  // one, so null there means "no check"). Computed only while on.
  const hasSolutionCheck = useMemo(() => !!puzzle && matchesSolution(puzzle, {}) !== null, [puzzle]);
  const solutionCheckRef = useRef(false);
  const [solutionCheck, setSolutionCheck] = useState(false);
  const [onTrack, setOnTrack] = useState<boolean | null>(null);
  const updateOnTrack = useCallback((values: Values) => {
    setOnTrack(solutionCheckRef.current && puzzle ? matchesSolution(puzzle, values) : null);
  }, [puzzle]);
  const toggleSolutionCheck = useCallback(() => {
    solutionCheckRef.current = !solutionCheckRef.current;
    setSolutionCheck(solutionCheckRef.current);
    updateOnTrack(userValuesRef.current);
  }, [updateOnTrack]);

  const syncHistory = useCallback(() => {
    setCanUndo(historyRef.current.canUndo);
    setCanRedo(historyRef.current.canRedo);
  }, []);

  const handleValuesChange = useCallback((values: Record<string, number>) => {
    const before = userValuesRef.current;
    if (baselinePendingRef.current) {
      baselinePendingRef.current = false;
    } else if (!sameValues(before, values)) {
      historyRef.current.record(before);
      syncHistory();
    }
    userValuesRef.current = values;
    updateOnTrack(values);
    if (puzzle) {
      setProgress(computeProgress(puzzle, values));
      setDebugJson(JSON.stringify(extractAnswer(puzzle, values), null, 2));
    }
  }, [puzzle, syncHistory, updateOnTrack]);

  /** Show a history snapshot: remount the board on it without recording a move. */
  const restoreValues = useCallback((values: Values) => {
    if (!puzzle) return;
    userValuesRef.current = values;
    baselinePendingRef.current = true;
    setCurrentAnswer(extractAnswer(puzzle, values));
    setRestoredValues(values);
    setRestoreKey((k) => k + 1);
    setProgress(computeProgress(puzzle, values));
    setDebugJson(JSON.stringify(extractAnswer(puzzle, values), null, 2));
    updateOnTrack(values);
    syncHistory();
  }, [puzzle, syncHistory, updateOnTrack]);

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.undo(userValuesRef.current);
    if (prev) restoreValues(prev);
  }, [restoreValues]);

  const handleRedo = useCallback(() => {
    const next = historyRef.current.redo(userValuesRef.current);
    if (next) restoreValues(next);
  }, [restoreValues]);

  // A pointer gesture on the board (tap or whole drag) is one step. It ends a beat
  // after release, so a change the board commits on release (and reports from an
  // effect) still lands in the same step.
  const handleBoardPointerDown = useCallback(() => {
    const strokeId = ++strokeIdRef.current;
    historyRef.current.beginStroke(userValuesRef.current);
    const end = () => {
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", end, true);
      setTimeout(() => {
        if (strokeIdRef.current === strokeId) historyRef.current.endStroke();
      }, 100);
    };
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", end, true);
  }, []);

  // Ctrl/⌘+Z undoes; Ctrl/⌘+Shift+Z or Ctrl+Y redoes (not while typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleUndo, handleRedo]);

  // Persist the finished snapshot. saveSnapshot retries transient failures
  // (e.g. Aurora resuming from a paused state); if it still fails we record the
  // error so the solve isn't silently lost and the user can retry.
  const persistCompletion = useCallback(async () => {
    if (!attemptId || !solveRef.current) return;
    setSavingSolve(true);
    try {
      const result = await saveSnapshot(attemptId, solveRef.current);
      if (result.newAchievements?.length) {
        setNewAchievements(result.newAchievements);
      }
      if (result.xp) setSolveXp(result.xp);
      setCompletionError(null);
    } catch (err: unknown) {
      setCompletionError(err instanceof Error ? err.message : "Save failed");
      // The player may have closed the dialog already; bring back the retry button.
      setShowCongratsDialog(true);
    } finally {
      setSavingSolve(false);
    }
  }, [attemptId]);

  const handleComplete = useCallback(() => {
    if (!puzzle || !attemptId) return;
    // Undo/redo can step back into the solved state; it counts once per attempt.
    if (completedRef.current) return;
    completedRef.current = true;
    const elapsedSeconds = timerRef.current?.getElapsed() ?? 0;
    timerRef.current?.stop();
    solveRef.current = {
      currentAnswer: extractAnswer(puzzle, userValuesRef.current),
      progress: computeProgress(puzzle, userValuesRef.current) / 100,
      elapsedSeconds,
      finished: true,
    };
    setFinalTime(elapsedSeconds);
    setNewAchievements([]);
    setSolveXp(null);
    setCompletionError(null);
    // Congratulate right away: the save can take 10+ seconds while the database wakes
    // up. XP and achievements join the dialog when it returns.
    void persistCompletion();
    if (relay) {
      const solvedNow = new Set(relay.solved).add(puzzle.id);
      // The questions this solve opened, with the digits it carried to them.
      setRelayNext(
        takersOf(puzzle.id, relay.groups).flatMap((t) => {
          const taker = relay.puzzles.get(t.puzzleId);
          if (!taker || solvedNow.has(t.puzzleId) || lockOf(t.puzzleId, relay.groups, solvedNow).length > 0) return [];
          const cells = relayCellsOf(t.puzzleId, relay.groups, taker.puzzleType, taker.canonRepr);
          return [{
            puzzle: taker,
            carried: t.labels.map((label) => {
              const cell = cells.find((c) => c.label === label && c.role === "in");
              return { label, digit: cell ? cellDigit(taker.puzzleType, taker.canonRepr, cell.r, cell.c) : undefined };
            }),
          }];
        })
      );
      const done = completedBy(puzzle.id, relay.groups, relay.solved);
      setRelay({ ...relay, solved: solvedNow });
      if (done.length > 0) {
        setRelayDone(done[0]);
        return;
      }
    }
    setShowCongratsDialog(true);
  }, [puzzle, attemptId, persistCompletion, relay]);

  async function startRelayNext(next: Puzzle) {
    const result = await createAttempt({
      player: PLAYER_ID,
      question: next.id,
      initialAnswer: extractAnswer(next as unknown as PuzzleDefinition, {}),
    });
    navigate(`/play/${next.id}?attempt=${result.attemptId}`);
  }

  // Closing the tab mid-save could lose the solve; have the browser ask first.
  useEffect(() => {
    if (!savingSolve) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [savingSolve]);

  useEffect(() => {
    if (!id) return;
    getPuzzle(id)
      .then((res) => setPuzzle(res.puzzle as PuzzleDefinition))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  // The puzzle's relays, if any: locks it until its givers are solved and marks its cells.
  const puzzleCollection = (puzzle as (PuzzleDefinition & { srcCollection?: number | null }) | null)?.srcCollection;
  useEffect(() => {
    if (!puzzle) return;
    let cancelled = false;
    loadRelayContext(puzzleCollection, PLAYER_ID)
      .then((ctx) => {
        if (cancelled) return;
        const mine = ctx && ctx.groups.some((g) => g.members.some((m) => m.puzzleId === puzzle.id)) ? ctx : null;
        setRelay(mine);
        if (mine && !mine.solved.has(puzzle.id) && lockOf(puzzle.id, mine.groups, mine.solved).length === 0) {
          const hasCarried = relayCellsOf(puzzle.id, mine.groups, puzzle.puzzleType, puzzle.canonRepr).some((c) => c.role === "in");
          if (hasCarried) setRelayArriving(takeArrival(puzzle.id));
        }
      })
      // Relays can't be read: play it as an ordinary puzzle.
      .catch(() => { if (!cancelled) setRelay(null); });
    return () => { cancelled = true; };
    // Once per puzzle; solving updates `relay` in place.
  }, [puzzle?.id, puzzleCollection]);

  const relayCells = useMemo<RelayCellsValue | null>(() => {
    if (!relay || !puzzle) return null;
    return { cells: relayCellsOf(puzzle.id, relay.groups, puzzle.puzzleType, puzzle.canonRepr), arriving: relayArriving };
  }, [relay?.groups, puzzle, relayArriving]);
  const relayLock = relay && puzzle && !relay.solved.has(puzzle.id) && !completedRef.current ? lockOf(puzzle.id, relay.groups, relay.solved) : [];
  const relayTitles = useMemo(
    () => new Map([...(relay?.puzzles.values() ?? [])].map((p) => [p.id, p.title] as [string, string | null])),
    [relay?.puzzles]
  );

  const puzzleType = puzzle?.puzzleType;
  useEffect(() => {
    if (puzzleType == null) return;
    let cancelled = false;
    listPuzzleTypes()
      .then((res) => {
        if (!cancelled) setTypeRule(res.puzzleTypes.find((t) => t.id === puzzleType)?.rule ?? null);
      })
      // No rule, no info button; the puzzle still plays.
      .catch(() => {});
    return () => { cancelled = true; };
  }, [puzzleType]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timeout);
  }, [toast]);

  async function handleSave() {
    if (!puzzle || !attemptId) return;
    setSaving(true);
    try {
      const answer = extractAnswer(puzzle, userValuesRef.current);
      const elapsedSeconds = timerRef.current?.getElapsed() ?? 0;
      const currentProgress = computeProgress(puzzle, userValuesRef.current) / 100;
      await saveSnapshot(attemptId, {
        currentAnswer: answer,
        progress: currentProgress,
        elapsedSeconds,
      });
      setToast("Progress saved successfully.");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Save failed";
      setToast(`Save failed: ${msg}`);
    } finally {
      setSaving(false);
    }
  }

  async function handleLoadClick() {
    if (!attemptId) return;
    setSnapshotsLoading(true);
    try {
      const res = await listSnapshots(attemptId);
      setSnapshots(res.snapshots);
      setSelectedSnapshotId(null);
      setShowLoadDialog(true);
    } finally {
      setSnapshotsLoading(false);
    }
  }

  async function handleConfirmLoad() {
    if (!attemptId || !selectedSnapshotId) return;
    const res = await getSnapshotById(attemptId, selectedSnapshotId);
    const snapshot = res.snapshot;
    const answer = typeof snapshot.currentAnswer === "string"
      ? JSON.parse(snapshot.currentAnswer)
      : snapshot.currentAnswer;
    setCurrentAnswer(answer);
    setRestoredValues(null);
    setTimerOffset(snapshot.elapsedSeconds);
    historyRef.current.reset();
    baselinePendingRef.current = true;
    completedRef.current = false;
    syncHistory();
    setBoardKey((k) => k + 1);
    setShowLoadDialog(false);
  }

  if (loading || (puzzle && relay === undefined)) return <p>Loading puzzle...</p>;
  if (error) return <p style={{ color: "red" }}>Error: {error}</p>;
  if (!puzzle) return <p>Puzzle not found.</p>;

  const difficultyStars = Array.from({ length: 5 }, (_, i) => i < puzzle.difficulty ? "★" : "☆").join("");

  return (
    <div>
      <Link to="/" style={{ display: "inline-block", marginBottom: "0.75rem", color: "#666", textDecoration: "none", fontSize: "0.85rem" }}>&larr; Back to puzzles</Link>

      {/* Info card */}
      <div style={infoCardStyle}>
        {/* Left content */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Puzzle type badge, with the rule popup's info button */}
          <div style={{ position: "relative", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <div style={puzzleTypeBadgeStyle}>
              {puzzle.puzzleTypeJpLabel}
            </div>
            <RuleInfo typeLabel={puzzle.puzzleTypeJpLabel} rule={typeRule} />
          </div>

          {/* Title */}
          <div style={{ margin: "0.5rem 0 0.6rem", fontSize: isMobile ? "1.1rem" : "1.25rem", fontWeight: 500, color: "#333" }}>
            {puzzle.title ?? "Untitled"}
          </div>

          {/* Metadata chips row */}
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.4rem", marginBottom: "0.5rem" }}>
            <span style={chipStyle}>
              <span style={{ color: "#f5a623", letterSpacing: 1 }}>{difficultyStars}</span>
              {" "}{DIFFICULTY_LABELS[puzzle.difficulty] || `${puzzle.difficulty}/5`}
            </span>
            {puzzle.author && (
              <span style={chipStyle}>
                <span style={{ opacity: 0.6 }}>by</span> {puzzle.author}
              </span>
            )}
            {puzzle.width && puzzle.height && (
              <span style={chipStyle}>
                {puzzle.width}&times;{puzzle.height}
              </span>
            )}
          </div>

          {/* Collection name */}
          {puzzle.srcCollectionName && (
            <div style={{ fontSize: "0.82rem", color: "#666", marginTop: "0.25rem" }}>
              {puzzle.srcCollectionName}
            </div>
          )}
        </div>

        {/* Right side: cover image */}
        {puzzle.srcCollectionCoverSrc && (
          <div style={coverImageStyle}>
            <img
              src={puzzle.srcCollectionCoverSrc}
              alt={`${puzzle.srcCollectionName} cover`}
              style={{ width: "100%", height: "auto", objectFit: "contain", borderRadius: 6, display: "block" }}
            />
          </div>
        )}
      </div>

      {/* Timer and action buttons */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.75rem" }}>
        <Timer ref={timerRef} startOffset={timerOffset} resetKey={boardKey} />
        {attemptId && (
          <>
            <button onClick={handleSave} disabled={saving} style={btnStyle}>
              {saving ? "Saving..." : "Save"}
            </button>
            <button onClick={handleLoadClick} disabled={snapshotsLoading} style={btnStyle}>
              {snapshotsLoading ? "Loading..." : "Load"}
            </button>
          </>
        )}
        <button
          onClick={() => setLiveValidate((v) => !v)}
          style={{ ...btnStyle, backgroundColor: liveValidate ? "#1976d2" : "#9e9e9e", marginLeft: "auto" }}
          title="Highlight contradictions in your answer as you solve"
        >
          Errors: {liveValidate ? "On" : "Off"}
        </button>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.75rem" }}>
        <div style={{ flex: 1, height: 8, backgroundColor: "#e0e0e0", borderRadius: 4, overflow: "hidden" }}>
          <div style={{ width: `${Math.min(progress, 100)}%`, height: "100%", backgroundColor: progress >= 100 ? "#4caf50" : "#1976d2", borderRadius: 4, transition: "width 0.3s ease" }} />
        </div>
        <span style={{ fontSize: "0.85rem", fontFamily: "monospace", minWidth: "3.5rem", textAlign: "right" }}>
          {progress.toFixed(1)} %
        </span>
      </div>
      {toast && (
        <div style={toastStyle}>
          {toast}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.75rem" }}>
        <button onClick={handleUndo} disabled={!canUndo} style={canUndo ? btnStyle : btnDisabled} title="Undo (Ctrl+Z)">
          ↶ Undo
        </button>
        <button onClick={handleRedo} disabled={!canRedo} style={canRedo ? btnStyle : btnDisabled} title="Redo (Ctrl+Shift+Z)">
          ↷ Redo
        </button>
        {hasSolutionCheck && (
          <button
            onClick={toggleSolutionCheck}
            style={{
              ...btnStyle,
              marginLeft: "auto",
              fontWeight: onTrack === null ? undefined : "bold",
              backgroundColor: onTrack === true ? "#2e7d32" : onTrack === false ? "#c62828" : "#9e9e9e",
            }}
            title="Whether every mark so far agrees with the solution (not which one is wrong): step back with Undo until it turns green"
          >
            {solutionCheck ? (onTrack ? "✓ On track" : "✗ Off track") : "Check: Off"}
          </button>
        )}
      </div>
      {relayLock.length > 0 ? (
        <div style={{ padding: "2rem 1rem", textAlign: "center", background: "#f7f5ff", border: "1px solid #d9d2ff", borderRadius: 8 }}>
          <div style={{ fontSize: "2.2rem" }}>🔒</div>
          <div style={{ fontWeight: 600, margin: "0.4rem 0" }}>This question is part of a relay</div>
          <div style={{ color: "#555", marginBottom: "0.9rem" }}>{lockMessage(relayLock, relayTitles)}</div>
          <div style={{ display: "flex", gap: "0.6rem", justifyContent: "center", flexWrap: "wrap" }}>
            {relayLock.map((l) => relay!.puzzles.get(l.puzzleId)).filter((p): p is Puzzle => !!p).map((p) => (
              <button key={p.id} style={btnPrimary} onClick={() => startRelayNext(p)}>
                Play {p.title || "the previous question"} →
              </button>
            ))}
          </div>
        </div>
      ) : (
      <BoardUiMemoryProvider memory={boardUiMemory}>
        {/* Fillomino (14) has its own pan & zoom viewport with keyboard follow. */}
        <ZoomFrame disabled={puzzle.puzzleType === 14}>
          <div onPointerDownCapture={handleBoardPointerDown}>
            <RelayCellsContext.Provider value={relayCells}>
              <PuzzleBoard key={`${boardKey}:${restoreKey}`} puzzle={puzzle} initialAnswer={currentAnswer} restoreValues={restoredValues} onValuesChange={handleValuesChange} onComplete={handleComplete} liveValidate={liveValidate} />
            </RelayCellsContext.Provider>
          </div>
        </ZoomFrame>
      </BoardUiMemoryProvider>
      )}

      <div style={{ marginTop: "1rem" }}>
        <button
          onClick={() => setDebugOpen((o) => !o)}
          style={{ fontSize: "0.8rem", padding: "0.25rem 0.75rem", background: "#f0f0f0", border: "1px solid #ccc", borderRadius: 4, cursor: "pointer" }}
        >
          {debugOpen ? "Hide" : "Show"} Answer JSON
        </button>
        {debugOpen && (
          <textarea
            readOnly
            value={debugJson}
            style={{ display: "block", marginTop: "0.5rem", width: "100%", maxWidth: 600, height: 200, fontFamily: "monospace", fontSize: "0.75rem", resize: "vertical" }}
          />
        )}
      </div>

      {showCongratsDialog && (
        <div style={overlayStyle}>
          <div style={dialogStyle}>
            <h3>Congratulations!</h3>
            <p>You solved the puzzle in <strong>{formatElapsed(finalTime)}</strong>!</p>
            {savingSolve && !completionError && (
              <p role="status" style={{ color: "#666", fontSize: "0.9rem" }}>Saving your solve…</p>
            )}
            {completionError && (
              <div style={{ marginTop: "0.75rem", padding: "0.75rem", backgroundColor: "#fdecea", border: "1px solid #f5c6cb", borderRadius: 6, textAlign: "left" }}>
                <div style={{ color: "#b71c1c", fontWeight: "bold", marginBottom: "0.25rem" }}>
                  Your solve couldn't be saved.
                </div>
                <div style={{ fontSize: "0.85rem", color: "#555", marginBottom: "0.5rem" }}>
                  {completionError}
                </div>
                <button onClick={persistCompletion} disabled={savingSolve} style={btnPrimary}>
                  {savingSolve ? "Retrying…" : "Retry save"}
                </button>
              </div>
            )}
            {relayNext.length > 0 && (
              <div style={{ marginTop: "0.75rem", padding: "0.75rem", background: "#f7f5ff", border: "1px solid #d9d2ff", borderRadius: 6, textAlign: "left" }}>
                {relayNext.map((n) => (
                  <div key={n.puzzle.id} style={{ display: "flex", alignItems: "center", gap: "0.75rem", justifyContent: "space-between", flexWrap: "wrap" }}>
                    <span>
                      🏃 {n.carried.map((c) => (c.digit !== undefined ? `${c.label} = ${c.digit}` : c.label)).join(", ")} carried to{" "}
                      <strong>{n.puzzle.title || "the next question"}</strong>
                    </span>
                    {/* The next question stays locked until this solve is saved. */}
                    <button
                      style={{ ...btnPrimary, opacity: savingSolve ? 0.5 : 1, cursor: savingSolve ? "default" : "pointer" }}
                      disabled={savingSolve}
                      onClick={() => startRelayNext(n.puzzle)}
                    >
                      Next in relay: {n.puzzle.title || "next"} →
                    </button>
                  </div>
                ))}
              </div>
            )}
            {solveXp && <SolveXpPanel xp={solveXp} />}
            {newAchievements.length > 0 && (
              <div style={{ marginTop: "1rem", textAlign: "left" }}>
                <p style={{ fontWeight: "bold", marginBottom: "0.5rem" }}>Achievements Unlocked!</p>
                {newAchievements.map((a) => (
                  <div key={a.id} style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.5rem", marginBottom: "0.5rem", backgroundColor: "#e8f5e9", border: "1px solid #a5d6a7", borderRadius: 6 }}>
                    <span style={{ fontSize: "1.5rem" }}>{a.icon}</span>
                    <div>
                      <strong>{unlockTitle(a)}</strong>
                      <div style={{ fontSize: "0.85rem", color: "#555" }}>{a.description}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: "1rem", justifyContent: "center", marginTop: "1rem" }}>
              <Link to="/" style={{ ...btnPrimary, textDecoration: "none", display: "inline-block" }}>
                Back to Puzzles
              </Link>
              <button onClick={() => setShowCongratsDialog(false)} style={btnCancel}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {relayDone && relay && (
        <RelayCelebration
          group={relayDone}
          name={relayName(relayDone, relayTitles)}
          puzzles={relay.puzzles}
          bonusXp={solveXp?.relaysCompleted?.find((r) => r.groupId === relayDone.id)?.xp ?? null}
          onContinue={() => {
            setRelayDone(null);
            setShowCongratsDialog(true);
          }}
        />
      )}

      {showLoadDialog && (
        <div style={overlayStyle}>
          <div style={dialogStyle}>
            <h3>Load Snapshot</h3>
            {snapshots.length === 0 ? (
              <p>No snapshots found for this attempt.</p>
            ) : (
              <table style={{ borderCollapse: "collapse", width: "100%" }}>
                <thead>
                  <tr>
                    <th style={thStyle}>Created</th>
                    <th style={thStyle}>Progress</th>
                    <th style={thStyle}>Elapsed</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedSnapshotId(s.id)}
                      style={{
                        cursor: "pointer",
                        backgroundColor: selectedSnapshotId === s.id ? "#bbdefb" : "transparent",
                      }}
                    >
                      <td style={tdStyle}>{new Date(s.createdAt).toLocaleString()}</td>
                      <td style={tdStyle}>{((s.progress ?? 0) * 100).toFixed(1)}%</td>
                      <td style={tdStyle}>{formatElapsed(s.elapsedSeconds ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style={{ display: "flex", gap: "1rem", justifyContent: "center", marginTop: "1rem" }}>
              <button
                onClick={handleConfirmLoad}
                disabled={!selectedSnapshotId}
                style={selectedSnapshotId ? btnPrimary : { ...btnPrimary, opacity: 0.5, cursor: "not-allowed" }}
              >
                Confirm Load
              </button>
              <button onClick={() => setShowLoadDialog(false)} style={btnCancel}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const infoCardStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: "1rem",
  padding: "1rem 1.25rem",
  marginBottom: "0.75rem",
  background: "#fafbfc",
  border: "1px solid #e5e7eb",
  borderRadius: 10,
};

const puzzleTypeBadgeStyle: React.CSSProperties = {
  display: "inline-block",
  padding: "0.3rem 0.9rem",
  fontSize: "0.95rem",
  fontWeight: 700,
  letterSpacing: 1,
  color: "#fff",
  background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
  borderRadius: 6,
};

const chipStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: "0.25rem",
  padding: "0.2rem 0.55rem",
  fontSize: "0.8rem",
  backgroundColor: "#fff",
  border: "1px solid #e5e7eb",
  borderRadius: 20,
  color: "#374151",
};

const coverImageStyle: React.CSSProperties = {
  width: 96,
  // Let the image show in full: no fixed height, no clipping. A negative top
  // margin lets a tall cover extend above the banner's top edge.
  alignSelf: "flex-start",
  marginTop: "-1.75rem",
  borderRadius: 6,
  border: "1px solid #e5e7eb",
  flexShrink: 0,
  backgroundColor: "#f3f4f6",
};

const btnStyle: React.CSSProperties = {
  padding: "0.35rem 1rem",
  fontSize: "0.9rem",
  backgroundColor: "#1976d2",
  color: "white",
  border: "none",
  borderRadius: 4,
  cursor: "pointer",
};

const btnDisabled: React.CSSProperties = {
  ...btnStyle,
  backgroundColor: "#bdbdbd",
  cursor: "default",
};

const toastStyle: React.CSSProperties = {
  padding: "0.5rem 1rem",
  marginBottom: "0.75rem",
  backgroundColor: "#e8f5e9",
  color: "#2e7d32",
  border: "1px solid #a5d6a7",
  borderRadius: 4,
  fontSize: "0.9rem",
};

const overlayStyle: React.CSSProperties = {
  position: "fixed",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: "rgba(0,0,0,0.4)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 1000,
};

const dialogStyle: React.CSSProperties = {
  background: "white",
  borderRadius: 8,
  padding: "2rem",
  maxWidth: 550,
  width: "90%",
  textAlign: "center",
};

const btnPrimary: React.CSSProperties = {
  padding: "0.5rem 1.5rem",
  fontSize: "1rem",
  backgroundColor: "#1976d2",
  color: "white",
  border: "none",
  borderRadius: 4,
  cursor: "pointer",
};

const btnCancel: React.CSSProperties = {
  padding: "0.4rem 1rem",
  fontSize: "0.9rem",
  backgroundColor: "transparent",
  color: "#666",
  border: "1px solid #ccc",
  borderRadius: 4,
  cursor: "pointer",
};

const thStyle: React.CSSProperties = {
  textAlign: "left",
  borderBottom: "1px solid #ccc",
  padding: "0.4rem 0.6rem",
};

const tdStyle: React.CSSProperties = {
  padding: "0.4rem 0.6rem",
  borderBottom: "1px solid #eee",
};
