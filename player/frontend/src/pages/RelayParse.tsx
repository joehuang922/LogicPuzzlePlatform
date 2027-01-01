import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Collection,
  PuzzleType,
  RelayGroup,
  RelayLabelsResponse,
  createPuzzle,
  createRelayGroup,
  creationTargets,
  getRelayGroup,
  listCollections,
  listPuzzleTypes,
  listRelayGroups,
  parseImage,
  parsePuzzleHeader,
  parseRelayLabels,
  sortCollections,
  updateRelayGroup,
} from "../api/client";
import CanonPreview from "../components/CanonPreview";
import PuzzleEditorModal from "../components/PuzzleEditorModal";
import { DIFFICULTY_OPTIONS } from "../constants";
import { useIsMobile } from "../hooks/useIsMobile";
import { cardStyle, errorStyle, fieldStyle, inputStyle } from "../styles/admin";
import { encodeForParser, loadImage } from "../utils/image";
import {
  ArrangedBoard,
  CarriedLetter,
  LabelProblem,
  LinkInput,
  LinkedBoard,
  RELAY_TYPES,
  RelayLabel,
  carriedFromGroup,
  gateSolve,
  labelProblems,
  linkRelay,
  questionNumber,
  relayDimensions,
  rolesFromOrder,
  suggestOrder,
  withCell,
} from "../utils/relay";
import { runLimited, withRetry } from "../utils/runLimited";

/**
 * Question relay page (docs/relay/relay.md, Phase 3): consecutive sudoku-family
 * questions where a boxed letter carries a digit from one question to the next.
 * Add one photo per question; the page reads each board's labels, suggests the
 * order, and lists label problems. Pick each board's type, parse, review, then link:
 * the boards are solved in a chain so every carried digit becomes a given of the
 * board taking it. Create saves each board as an ordinary puzzle, then the group.
 */

const MAX_IMAGES = 30;
// The parser Lambdas share the account's concurrency cap of 10 (as the batch upload).
const IN_FLIGHT = 3;

interface Board {
  id: string;
  name: string;
  url: string;
  base64: string;
  /** Uploaded-image pixels per pixel sent to the parser (the grid comes back in the latter). */
  scale: number;
  width: number;
  height: number;
  labelStatus: "reading" | "done" | "error";
  labelError?: string;
  grid: RelayLabelsResponse["grid"];
  gridReason?: string;
  /** The labels as arranged by the admin (starting from the ones detected). */
  labels: RelayLabel[];
  title: string;
  author: string;
  difficulty: string;
  puzzleType: number | null;
  parseStatus: "idle" | "parsing" | "done" | "error";
  parseError?: string;
  canonRepr?: string;
  /** The labels the type's parser found, to compare with the arranged ones. */
  parsedLabels?: RelayLabel[];
  editorOpen: boolean;
  createdId?: string;
  createError?: string;
}

interface Continuation {
  group: RelayGroup;
  carried: CarriedLetter[];
  used: Set<string>;
  problems: string[];
}

let nextId = 1;

const buttonLike: React.CSSProperties = {
  display: "inline-block", padding: "0.35rem 0.75rem", border: "1px solid #4a90d9", borderRadius: 4,
  background: "#f0f7ff", color: "#1a5fa8", cursor: "pointer", fontSize: "0.9rem",
};
const bigButton: React.CSSProperties = { padding: "0.6rem 1rem", fontSize: "1rem" };
const small: React.CSSProperties = { padding: "0.2rem 0.5rem", fontSize: "0.8rem" };
const STATUS_COLORS: Record<string, string> = {
  solved: "#2e7d32", waiting: "#b26a00", conflict: "#c62828", none: "#c62828", multiple: "#c62828", unknown: "#b26a00",
};
const STATUS_TEXT: Record<string, string> = {
  solved: "Solved", waiting: "Waiting", conflict: "Conflict", none: "No solution", multiple: "Several solutions", unknown: "Not proven",
};

const boardName = (b: Board) => b.title.trim() || b.name;
const sameCell = (a: RelayLabel, b: RelayLabel) => a.r === b.r && a.c === b.c;

/** Why the link worker stopped: a message from it, or null when it never ran. */
class WorkerUnavailable extends Error {}

/**
 * Link the boards in a worker (the gate can take seconds a board on a phone). If the
 * worker can't start, link on the page instead. That happens when the site was
 * redeployed since the page was opened: the worker file is renamed whenever the solver
 * changes, and the old one is gone. The page's own bundle has the solver.
 */
async function linkBoards(boards: LinkInput[], carried: [string, number][]): Promise<{ result: LinkedBoard[]; onPage: boolean }> {
  try {
    return { result: await linkInWorker(boards, carried), onPage: false };
  } catch (e) {
    if (!(e instanceof WorkerUnavailable)) throw e;
    // Let the "Linking…" state paint before the page is busy.
    await new Promise((r) => setTimeout(r, 50));
    return { result: linkRelay(boards, gateSolve, new Map(carried)), onPage: true };
  }
}

function linkInWorker(boards: LinkInput[], carried: [string, number][]): Promise<LinkedBoard[]> {
  return new Promise((resolve, reject) => {
    let w: Worker;
    try {
      w = new Worker(new URL("../workers/relayLink.worker.ts", import.meta.url), { type: "module" });
    } catch (e) {
      reject(new WorkerUnavailable(String(e)));
      return;
    }
    w.onmessage = (e: MessageEvent<{ result?: LinkedBoard[]; error?: string }>) => {
      w.terminate();
      if (e.data.result) resolve(e.data.result);
      else reject(new Error(`Linking failed: ${e.data.error || "unknown error"}`));
    };
    w.onerror = (e) => {
      w.terminate();
      // No message: the script didn't load (or the browser killed the worker).
      reject(e.message ? new Error(`Linking failed: ${e.message}`) : new WorkerUnavailable("no message"));
    };
    w.postMessage({ boards, carried });
  });
}

export default function RelayParse() {
  const isMobile = useIsMobile();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [puzzleTypes, setPuzzleTypes] = useState<PuzzleType[]>([]);
  const [srcCollection, setSrcCollection] = useState("");
  const [groupName, setGroupName] = useState("");
  const [defaultDifficulty, setDefaultDifficulty] = useState("");
  const [groups, setGroups] = useState<RelayGroup[] | null>(null);
  const [groupsError, setGroupsError] = useState<string | null>(null);
  const [continueId, setContinueId] = useState("");
  const [continuation, setContinuation] = useState<Continuation | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [adding, setAdding] = useState(0);
  const [manualOrder, setManualOrder] = useState(false);
  const [link, setLink] = useState<{ key: string; running: boolean; result: LinkedBoard[] | null; error?: string; onPage?: boolean } | null>(null);
  const [creating, setCreating] = useState(false);
  const [grouping, setGrouping] = useState<{ error?: string; groupId?: number } | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    listCollections().then((r) => setCollections(creationTargets(sortCollections(r.collections)))).catch(() => {});
    listPuzzleTypes().then((r) => setPuzzleTypes(r.puzzleTypes.filter((t) => RELAY_TYPES.includes(t.id)))).catch(() => {});
    const owned = urls.current;
    return () => owned.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  // The collection's saved groups, to continue one.
  useEffect(() => {
    setGroups(null);
    setGroupsError(null);
    setContinueId("");
    setContinuation(null);
    if (!srcCollection) return;
    listRelayGroups(Number(srcCollection))
      .then((r) => setGroups(r.groups))
      .catch((e) => setGroupsError(e instanceof Error ? e.message : String(e)));
  }, [srcCollection]);

  useEffect(() => {
    setContinuation(null);
    if (!continueId) return;
    getRelayGroup(Number(continueId))
      .then((r) => {
        const { carried, used } = carriedFromGroup(r.group.members, r.puzzles);
        setContinuation({ group: r.group, carried, used, problems: r.problems });
      })
      .catch((e) => setGroupsError(e instanceof Error ? e.message : String(e)));
  }, [continueId]);

  const update = (id: string, patch: Partial<Board>) =>
    setBoards((bs) => bs.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const carriedLetters = useMemo(() => new Set(continuation?.carried.map((c) => c.label) ?? []), [continuation]);
  const carriedDigits = useMemo(
    () => (continuation?.carried ?? []).filter((c) => c.digit !== null).map((c) => [c.label, c.digit!] as [string, number]),
    [continuation],
  );

  const arranged: ArrangedBoard[] = boards.map((b) => ({ id: b.id, labels: b.labels, number: questionNumber(b.title) }));
  const byId = new Map(boards.map((b) => [b.id, b]));
  const problems: LabelProblem[] = useMemo(() => {
    const list = labelProblems(arranged, carriedLetters, (a) => boardName(byId.get(a.id)!));
    if (continuation) {
      const reused = new Set(boards.flatMap((b) => b.labels.map((l) => l.label)).filter((l) => continuation.used.has(l) && !carriedLetters.has(l)));
      for (const l of reused) list.push({ blocking: true, message: `Label ${l} is already linked within the group being continued` });
      const onBoards = new Set(boards.flatMap((b) => b.labels.map((l) => l.label)));
      for (const c of continuation.carried) {
        if (c.digit === null) list.push({ blocking: true, message: `Label ${c.label}: ${c.fromTitle} has no verified solution, so its digit isn't known` });
        if (boards.length && !onBoards.has(c.label)) list.push({ blocking: true, message: `Label ${c.label}, carried from ${c.fromTitle}, is on none of these boards: add the board taking it` });
      }
    }
    return list;
  }, [boards, carriedLetters, continuation]);
  const blocking = problems.filter((p) => p.blocking);
  const allRead = boards.length > 0 && boards.every((b) => b.labelStatus !== "reading");

  // Once every board's labels are read, put them in the suggested order, until the
  // admin orders them by hand.
  useEffect(() => {
    if (!allRead || manualOrder) return;
    const order = suggestOrder(arranged, carriedLetters);
    if (order.join() !== boards.map((b) => b.id).join()) setBoards((bs) => order.map((id) => bs.find((b) => b.id === id)!).filter(Boolean));
  }, [allRead, manualOrder, boards.map((b) => `${b.id}:${b.labels.map((l) => l.label).join("")}:${b.title}`).join(), carriedLetters]);

  const locked = boards.some((b) => b.createdId) || creating;

  async function readBoard(board: Board) {
    update(board.id, { labelStatus: "reading", labelError: undefined });
    const [labels, header] = await Promise.allSettled([
      withRetry(() => parseRelayLabels(board.base64)),
      withRetry(() => parsePuzzleHeader(board.base64)),
    ]);
    setBoards((bs) => bs.map((b) => {
      if (b.id !== board.id) return b;
      const next = { ...b };
      if (labels.status === "fulfilled") {
        next.labelStatus = "done";
        next.grid = labels.value.grid;
        next.gridReason = labels.value.reason;
        if (!b.labels.length) next.labels = labels.value.labels ?? [];
      } else {
        next.labelStatus = "error";
        next.labelError = labels.reason instanceof Error ? labels.reason.message : String(labels.reason);
      }
      if (header.status === "fulfilled") {
        next.title = b.title || header.value.title || "";
        next.author = b.author || header.value.author || "";
        next.difficulty = b.difficulty || (header.value.difficulty ? String(header.value.difficulty) : "");
      }
      return next;
    }));
  }

  async function addFiles(files: FileList | null) {
    if (!files) return;
    const list = Array.from(files).slice(0, Math.max(0, MAX_IMAGES - boards.length));
    if (list.length < files.length) alert(`At most ${MAX_IMAGES} photos: the rest were left out.`);
    setAdding((n) => n + list.length);
    const added: Board[] = [];
    for (const file of list) {
      const url = URL.createObjectURL(file);
      try {
        const img = await loadImage(url);
        const { base64, scale } = await encodeForParser(file, img);
        urls.current.push(url);
        const board: Board = {
          id: `b${nextId++}`, name: file.name, url, base64, scale,
          width: img.naturalWidth, height: img.naturalHeight,
          labelStatus: "reading", grid: null, labels: [],
          title: "", author: "", difficulty: defaultDifficulty,
          puzzleType: null, parseStatus: "idle", editorOpen: false,
        };
        added.push(board);
      } catch (e) {
        URL.revokeObjectURL(url);
        alert(`${file.name}: ${e instanceof Error ? e.message : e}`);
      } finally {
        setAdding((n) => n - 1);
      }
    }
    setBoards((bs) => {
      const lastType = bs.length ? bs[bs.length - 1].puzzleType : null;
      return [...bs, ...added.map((b) => ({ ...b, puzzleType: lastType }))];
    });
    setLink(null);
    await runLimited(added, IN_FLIGHT, readBoard);
  }

  function move(index: number, by: number) {
    const to = index + by;
    if (to < 0 || to >= boards.length) return;
    setManualOrder(true);
    setBoards((bs) => {
      const copy = [...bs];
      [copy[index], copy[to]] = [copy[to], copy[index]];
      return copy;
    });
  }

  function remove(id: string) {
    setBoards((bs) => bs.filter((b) => b.id !== id));
  }

  /** Tap on a cell: add, rename or (with an empty answer) remove its label. */
  function editLabel(board: Board, r: number, c: number) {
    if (locked) return;
    const existing = board.labels.find((l) => l.r === r && l.c === c);
    const answer = window.prompt(
      `Label letter for row ${r + 1}, column ${c + 1}${existing ? " (empty to remove it)" : ""}`,
      existing && existing.label !== "?" ? existing.label : "",
    );
    if (answer === null) return;
    const letter = answer.trim().toUpperCase();
    if (letter && !/^[A-Z]$/.test(letter)) {
      alert("A label is one letter, A to Z.");
      return;
    }
    const others = board.labels.filter((l) => !(l.r === r && l.c === c));
    update(board.id, { labels: letter ? [...others, { label: letter, r, c }] : others });
  }

  function setType(index: number, type: number | null) {
    setBoards((bs) => bs.map((b, i) => {
      if (i === index) return b.puzzleType === type ? b : { ...b, puzzleType: type, parseStatus: "idle", canonRepr: undefined, parsedLabels: undefined, parseError: undefined };
      // Boards after it with no type yet take it too.
      if (i > index && b.puzzleType === null) return { ...b, puzzleType: type };
      return b;
    }));
  }

  async function parseBoard(board: Board) {
    if (!board.puzzleType) return;
    update(board.id, { parseStatus: "parsing", parseError: undefined });
    try {
      const scale = collections.find((c) => String(c.id) === srcCollection)?.effectiveDifficultyScale;
      const res = await parseImage(board.base64, board.puzzleType, scale);
      setBoards((bs) => bs.map((b) => {
        if (b.id !== board.id) return b;
        // The arranged labels are the ones used: blank their cells whatever was read.
        let canon: unknown = res.canon;
        for (const l of b.labels) canon = withCell(b.puzzleType!, canon, l.r, l.c, 0);
        return {
          ...b,
          parseStatus: "done",
          canonRepr: JSON.stringify(canon, null, 2),
          parsedLabels: res.relayLabels ?? [],
          title: b.title || res.metadata?.title || "",
          author: b.author || res.metadata?.author || "",
          difficulty: b.difficulty || (res.metadata?.difficulty ? String(res.metadata.difficulty) : ""),
        };
      }));
    } catch (e) {
      update(board.id, { parseStatus: "error", parseError: e instanceof Error ? e.message : String(e) });
    }
  }

  async function parseAll() {
    setLink(null);
    await runLimited(boards.filter((b) => b.parseStatus !== "done" && !b.createdId), IN_FLIGHT, parseBoard);
  }

  const roles = rolesFromOrder(arranged, carriedLetters);
  const linkInputs: LinkInput[] | null = boards.every((b) => b.parseStatus === "done" && b.canonRepr && b.puzzleType)
    ? boards.map((b, i) => ({ id: b.id, puzzleType: b.puzzleType!, canon: JSON.parse(b.canonRepr!), labels: roles[i] }))
    : null;
  const linkKey = linkInputs ? JSON.stringify([linkInputs, carriedDigits]) : "";
  const linkFresh = link !== null && link.key === linkKey && !link.running;
  const linked = linkFresh && link.result ? new Map(link.result.map((r) => [r.id, r])) : null;

  async function runLink() {
    if (!linkInputs) return;
    const key = linkKey;
    setLink({ key, running: true, result: null });
    try {
      const { result, onPage } = await linkBoards(linkInputs, carriedDigits);
      setLink((l) => (l?.key === key ? { key, running: false, result, onPage } : l));
    } catch (e) {
      setLink((l) => (l?.key === key ? { key, running: false, result: null, error: e instanceof Error ? e.message : String(e) } : l));
    }
  }

  const createBlockedBy =
    !srcCollection ? "pick the collection" :
    blocking.length ? "fix the label problems" :
    !linked ? "link the boards" :
    [...linked.values()].some((r) => r.status !== "solved") ? "every board must be solved" :
    boards.some((b) => !b.difficulty) ? "set every board's difficulty" :
    null;

  async function createAll() {
    if (!linked || createBlockedBy) return;
    setCreating(true);
    setGrouping(null);
    const ids = new Map(boards.filter((b) => b.createdId).map((b) => [b.id, b.createdId!]));
    for (const b of boards) {
      if (b.createdId) continue;
      const canon = linked.get(b.id)!.canon;
      try {
        const res = await createPuzzle({
          puzzleType: b.puzzleType!,
          difficulty: Number(b.difficulty),
          canonRepr: canon as Record<string, unknown>,
          title: b.title.trim() || undefined,
          author: b.author.trim() || undefined,
          ...relayDimensions(b.puzzleType!, canon),
          srcCollection: Number(srcCollection),
        });
        ids.set(b.id, res.id);
        update(b.id, { createdId: res.id, createError: undefined });
      } catch (e) {
        update(b.id, { createError: e instanceof Error ? e.message : String(e) });
      }
    }
    if (ids.size === boards.length) await saveGroup(ids);
    setCreating(false);
  }

  async function saveGroup(ids: Map<string, string>) {
    const members = boards.map((b, i) => ({ puzzleId: ids.get(b.id)!, labels: roles[i] }));
    try {
      const res = continuation
        ? await updateRelayGroup(continuation.group.id, { append: members })
        : await createRelayGroup({ srcCollection: Number(srcCollection), name: groupName.trim() || null, members });
      setGrouping({ groupId: res.group.id });
    } catch (e) {
      setGrouping({ error: e instanceof Error ? e.message : String(e) });
    }
  }

  const allCreated = boards.length > 0 && boards.every((b) => b.createdId);
  const parsedCount = boards.filter((b) => b.parseStatus === "done").length;
  const parseBlockedBy =
    !allRead ? "wait for the labels to be read" :
    boards.some((b) => !b.puzzleType) ? "pick every board's type" :
    blocking.length ? "fix the label problems" :
    null;

  return (
    <div>
      <p><Link to="/admin">← Admin</Link></p>
      <h1 style={isMobile ? { fontSize: "1.4rem" } : undefined}>Question relay</h1>
      <p style={{ color: "#555", marginTop: 0 }}>
        Consecutive sudoku-family questions where a boxed letter carries a digit from one question to the
        next. Add one photo per question: each board is saved as an ordinary puzzle with its carried digits
        as givens, and the chain as a relay group.
      </p>

      <section style={cardStyle}>
        <h2 style={{ marginTop: 0 }}>1. Set up</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "0.75rem" }}>
          <label style={fieldStyle}>Collection *
            <select style={inputStyle} value={srcCollection} disabled={locked} onChange={(e) => setSrcCollection(e.target.value)}>
              <option value="">— Select —</option>
              {collections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label style={fieldStyle}>Continue a saved relay
            <select style={inputStyle} value={continueId} disabled={locked || !groups?.length} onChange={(e) => setContinueId(e.target.value)}>
              <option value="">— New relay —</option>
              {groups?.map((g) => <option key={g.id} value={g.id}>{g.name || `Relay #${g.id}`} ({g.members.length} questions)</option>)}
            </select>
          </label>
          {!continueId && (
            <label style={fieldStyle}>Relay name
              <input style={inputStyle} value={groupName} disabled={locked} placeholder="e.g. Q164–166" onChange={(e) => setGroupName(e.target.value)} />
            </label>
          )}
          <label style={fieldStyle}>Default difficulty
            <select style={inputStyle} value={defaultDifficulty} onChange={(e) => setDefaultDifficulty(e.target.value)}>
              <option value="">— From the scan —</option>
              {DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
        </div>
        {groupsError && <p style={errorStyle}>{groupsError}</p>}
        {continuation && (
          <div style={{ marginTop: "0.5rem", fontSize: "0.9rem" }}>
            {continuation.carried.length
              ? <>Carried in: {continuation.carried.map((c) => `${c.label} = ${c.digit ?? "?"} from ${c.fromTitle}`).join("; ")}</>
              : <span style={{ color: "#b26a00" }}>This relay hands no letter on: nothing to continue from.</span>}
            {continuation.problems.length > 0 && (
              <p style={{ color: "#b26a00", margin: "0.25rem 0 0" }}>The saved relay has problems: {continuation.problems.join("; ")}</p>
            )}
          </div>
        )}
      </section>

      <section style={cardStyle}>
        <h2 style={{ marginTop: 0 }}>2. Photos and labels</h2>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
          <label style={{ ...buttonLike, ...(isMobile ? bigButton : {}) }}>
            {isMobile ? "Choose photos" : "Add images"}
            <input type="file" accept="image/*" multiple hidden disabled={locked} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          </label>
          {isMobile && (
            <label style={{ ...buttonLike, ...bigButton }}>
              Take photo
              <input type="file" accept="image/*" capture="environment" hidden disabled={locked} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </label>
          )}
          {boards.length > 1 && (
            <button disabled={locked} onClick={() => { setManualOrder(false); }}>Suggested order</button>
          )}
        </div>
        <p style={{ color: "#555", fontSize: "0.85rem", marginTop: 0 }}>
          One photo per question. Tap a cell on a photo to add a label, change its letter, or remove it
          (to move one, remove it and tap its cell). Order the boards so each letter goes from the board
          giving it to the board taking it.
        </p>
        {adding > 0 && <p style={{ color: "#555" }}>Preparing {adding} image{adding > 1 ? "s" : ""}…</p>}

        {boards.length > 0 && (
          <p style={{ fontWeight: "bold", margin: "0.5rem 0" }}>
            {boards.map((b) => `${boardName(b)}: ${b.labels.map((l) => l.label).sort().join(" + ") || "no labels"}`).join("  →  ")}
          </p>
        )}
        <ProblemList problems={problems} />

        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {boards.map((b, i) => (
            <BoardCard
              key={b.id}
              board={b}
              index={i}
              count={boards.length}
              roles={roles[i]}
              puzzleTypes={puzzleTypes}
              locked={locked}
              linked={linked?.get(b.id)}
              onMove={(by) => move(i, by)}
              onRemove={() => remove(b.id)}
              onRetry={() => readBoard(b)}
              onTapCell={(r, c) => editLabel(b, r, c)}
              onAddLabel={(l) => update(b.id, { labels: [...b.labels.filter((x) => !sameCell(x, l)), l] })}
              onRemoveLabel={(l) => update(b.id, { labels: b.labels.filter((x) => !sameCell(x, l)) })}
              onType={(t) => setType(i, t)}
              onChange={(patch) => update(b.id, patch)}
            />
          ))}
        </div>
      </section>

      {boards.length > 0 && (
        <section style={cardStyle}>
          <h2 style={{ marginTop: 0 }}>3. Parse and review</h2>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
            <button disabled={!!parseBlockedBy || locked || boards.some((b) => b.parseStatus === "parsing")} onClick={parseAll}>
              {boards.some((b) => b.parseStatus === "parsing")
                ? `Parsing… (${parsedCount}/${boards.length})`
                : parsedCount && parsedCount < boards.length ? "Parse the rest" : parsedCount ? "All parsed" : `Parse ${boards.length} board${boards.length > 1 ? "s" : ""}`}
            </button>
            {parseBlockedBy && <span style={errorStyle}>Can't parse yet: {parseBlockedBy}</span>}
          </div>
          <p style={{ color: "#555", fontSize: "0.85rem" }}>
            Check each board against its photo and fix misreads with Edit (on the board cards above). Label
            cells stay blank here: linking fills the carried digits in.
          </p>
        </section>
      )}

      {parsedCount > 0 && parsedCount === boards.length && (
        <section style={cardStyle}>
          <h2 style={{ marginTop: 0 }}>4. Link and create</h2>
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
            <button disabled={!linkInputs || link?.running || creating || blocking.length > 0} onClick={runLink}>
              {link?.running ? "Linking…" : linkFresh ? "Link again" : "Link the boards"}
            </button>
            {link && !link.running && !linkFresh && link.result && <span style={{ color: "#b26a00" }}>Changed since linking: link again.</span>}
            {link?.error && <span style={errorStyle}>{link.error}</span>}
            {linkFresh && link.onPage && (
              <span style={{ color: "#555", fontSize: "0.85rem" }}>
                Linked on the page: the site was updated since this page was opened. Reload it before your next relay.
              </span>
            )}
          </div>
          {linked && (
            <ul style={{ paddingLeft: "1.2rem" }}>
              {boards.map((b) => {
                const r = linked.get(b.id)!;
                return (
                  <li key={b.id}>
                    <b>{boardName(b)}</b>:{" "}
                    <span style={{ color: STATUS_COLORS[r.status] }}>{STATUS_TEXT[r.status]}</span>
                    {Object.keys(r.digits).length > 0 && <> ({Object.entries(r.digits).map(([k, v]) => `${k} = ${v}`).join(", ")})</>}
                    {r.message && <> — {r.message}</>}
                  </li>
                );
              })}
            </ul>
          )}
          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
            <button disabled={!!createBlockedBy || creating || (allCreated && !!grouping?.groupId)} onClick={createAll}>
              {creating ? "Creating…" : allCreated ? "Created" : `Create ${boards.length} puzzles and the relay`}
            </button>
            {createBlockedBy && !allCreated && <span style={errorStyle}>Can't create yet: {createBlockedBy}</span>}
          </div>
          {boards.some((b) => b.createError) && (
            <p style={errorStyle}>
              Some boards weren't created (see their cards). Fix them and press Create again: the created ones
              aren't sent twice, and the relay is saved once all exist.
            </p>
          )}
          {grouping?.groupId && (
            <p style={{ color: "#2e7d32" }}>
              Created {boards.length} puzzles and {continuation ? `added them to relay #${grouping.groupId}` : `relay #${grouping.groupId}`}.
            </p>
          )}
          {grouping?.error && (
            <div>
              <p style={errorStyle}>The puzzles exist, but the relay wasn't saved: {grouping.error}</p>
              <button onClick={() => saveGroup(new Map(boards.map((b) => [b.id, b.createdId!])))}>Retry saving the relay</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function ProblemList({ problems }: { problems: LabelProblem[] }) {
  if (!problems.length) return null;
  return (
    <ul style={{ margin: "0 0 0.75rem", paddingLeft: "1.2rem" }}>
      {problems.map((p, i) => (
        <li key={i} style={{ color: p.blocking ? "#c62828" : "#b26a00" }}>{p.message}</li>
      ))}
    </ul>
  );
}

function BoardCard({
  board: b, index, count, roles, puzzleTypes, locked, linked,
  onMove, onRemove, onRetry, onTapCell, onAddLabel, onRemoveLabel, onType, onChange,
}: {
  board: Board;
  index: number;
  count: number;
  roles: { label: string; r: number; c: number; role: "in" | "out" }[];
  puzzleTypes: PuzzleType[];
  locked: boolean;
  linked?: LinkedBoard;
  onMove: (by: number) => void;
  onRemove: () => void;
  onRetry: () => void;
  onTapCell: (r: number, c: number) => void;
  onAddLabel: (l: RelayLabel) => void;
  onRemoveLabel: (l: RelayLabel) => void;
  onType: (t: number | null) => void;
  onChange: (patch: Partial<Board>) => void;
}) {
  const [manual, setManual] = useState({ label: "", r: "", c: "" });
  const roleOf = (l: RelayLabel) => roles.find((x) => sameCell(x, l))?.role;
  // Where the parse and the arranged labels disagree.
  const notes: string[] = [];
  if (b.parseStatus === "done" && b.parsedLabels) {
    for (const p of b.parsedLabels) if (!b.labels.some((l) => sameCell(l, p))) notes.push(`the parse found a label at row ${p.r + 1}, column ${p.c + 1} that isn't in your labels (its cell was left blank: check it against the photo)`);
    for (const l of b.labels) if (!b.parsedLabels.some((p) => sameCell(l, p))) notes.push(`the parse didn't find label ${l.label} at row ${l.r + 1}, column ${l.c + 1} (its cell is blanked anyway)`);
  }

  return (
    <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: "0.75rem", background: b.createdId ? "#f1f8e9" : "#fff" }}>
      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.5rem" }}>
        <b>{index + 1}. {boardName(b)}</b>
        <span style={{ color: "#555" }}>
          {[...b.labels].sort((x, y) => x.label.localeCompare(y.label)).map((l) => `${l.label}${roleOf(l) === "in" ? " (in)" : roleOf(l) === "out" ? " (out)" : ""}`).join(" + ") || "no labels"}
        </span>
        {b.labelStatus === "reading" && <span style={{ color: "#666" }}>reading labels…</span>}
        {b.createdId && <span style={{ color: "#2e7d32" }}>Created</span>}
        {linked && <span style={{ color: STATUS_COLORS[linked.status] }}>{STATUS_TEXT[linked.status]}</span>}
        <span style={{ marginLeft: "auto", display: "flex", gap: "0.25rem" }}>
          <button style={small} disabled={locked || index === 0} onClick={() => onMove(-1)} aria-label="Move up">↑</button>
          <button style={small} disabled={locked || index === count - 1} onClick={() => onMove(1)} aria-label="Move down">↓</button>
          <button style={small} disabled={locked} onClick={onRemove} aria-label="Remove">✗</button>
        </span>
      </div>

      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 280px", maxWidth: 480 }}>
          <PhotoWithLabels board={b} roleOf={roleOf} onTapCell={onTapCell} />
          {b.labelStatus === "error" && (
            <p style={errorStyle}>{b.labelError} <button style={small} onClick={onRetry}>Retry</button></p>
          )}
          {b.labelStatus === "done" && !b.grid && (
            <p style={{ color: "#b26a00", fontSize: "0.85rem" }}>
              No grid found on this photo{b.gridReason ? ` (${b.gridReason})` : ""}: add its labels by row and column below.
            </p>
          )}
        </div>

        <div style={{ flex: "1 1 240px", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <label style={fieldStyle}>Type *
            <select style={inputStyle} value={b.puzzleType ?? ""} disabled={locked} onChange={(e) => onType(e.target.value ? Number(e.target.value) : null)}>
              <option value="">— Select —</option>
              {puzzleTypes.map((t) => <option key={t.id} value={t.id}>{t.jpLabel}</option>)}
            </select>
          </label>
          <label style={fieldStyle}>Title
            <input style={inputStyle} value={b.title} disabled={!!b.createdId} onChange={(e) => onChange({ title: e.target.value })} />
          </label>
          <label style={fieldStyle}>Author
            <input style={inputStyle} value={b.author} disabled={!!b.createdId} onChange={(e) => onChange({ author: e.target.value })} />
          </label>
          <label style={fieldStyle}>Difficulty *
            <select style={inputStyle} value={b.difficulty} disabled={!!b.createdId} onChange={(e) => onChange({ difficulty: e.target.value })}>
              <option value="">— Select —</option>
              {DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
          <div style={{ fontSize: "0.85rem" }}>
            Labels:{" "}
            {b.labels.length === 0 && <span style={{ color: "#777" }}>none</span>}
            {[...b.labels].sort((x, y) => x.r - y.r || x.c - y.c).map((l) => (
              <span key={`${l.r},${l.c}`} style={{ display: "inline-flex", alignItems: "center", gap: 2, marginRight: 6 }}>
                {l.label} r{l.r + 1}c{l.c + 1}
                {!locked && <button style={{ ...small, padding: "0 0.3rem" }} onClick={() => onRemoveLabel(l)} aria-label={`Remove label ${l.label}`}>✗</button>}
              </span>
            ))}
          </div>
          {!locked && (
            <div style={{ display: "flex", gap: "0.25rem", alignItems: "center", fontSize: "0.85rem" }}>
              <input style={{ ...inputStyle, width: 40 }} placeholder="A" maxLength={1} value={manual.label} onChange={(e) => setManual({ ...manual, label: e.target.value.toUpperCase() })} />
              row <input style={{ ...inputStyle, width: 48 }} inputMode="numeric" value={manual.r} onChange={(e) => setManual({ ...manual, r: e.target.value })} />
              col <input style={{ ...inputStyle, width: 48 }} inputMode="numeric" value={manual.c} onChange={(e) => setManual({ ...manual, c: e.target.value })} />
              <button
                style={small}
                disabled={!/^[A-Z]$/.test(manual.label) || !(Number(manual.r) >= 1) || !(Number(manual.c) >= 1)}
                onClick={() => {
                  onAddLabel({ label: manual.label, r: Number(manual.r) - 1, c: Number(manual.c) - 1 });
                  setManual({ label: "", r: "", c: "" });
                }}
              >
                Add
              </button>
            </div>
          )}
        </div>
      </div>

      {b.parseStatus === "parsing" && <p style={{ color: "#666" }}>Parsing…</p>}
      {b.parseStatus === "error" && <p style={errorStyle}>Parse failed: {b.parseError}</p>}
      {b.createError && <p style={errorStyle}>Not created: {b.createError}</p>}
      {linked?.message && <p style={{ color: STATUS_COLORS[linked.status], fontSize: "0.85rem" }}>{linked.message}</p>}
      {notes.map((n, i) => <p key={i} style={{ color: "#b26a00", fontSize: "0.85rem", margin: "0.25rem 0" }}>Check: {n}.</p>)}
      {b.parseStatus === "done" && b.canonRepr && b.puzzleType && (
        <div style={{ marginTop: "0.5rem" }}>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.25rem" }}>
            <span style={{ fontSize: "0.85rem", color: "#555" }}>As parsed (label cells blank):</span>
            {!b.createdId && <button style={small} onClick={() => onChange({ editorOpen: true })}>Edit</button>}
          </div>
          {!b.editorOpen && <CanonPreview puzzleType={b.puzzleType} canonRepr={b.canonRepr} />}
          {b.editorOpen && (
            <PuzzleEditorModal
              puzzleType={b.puzzleType}
              puzzleTypes={puzzleTypes}
              imageUrl={b.url}
              initialCanon={b.canonRepr}
              initialTitle={b.title}
              initialAuthor={b.author}
              initialDifficulty={Number(b.difficulty) || 3}
              showAuthor={true}
              showCollection={false}
              onDone={(result) => onChange({
                title: result.title,
                author: result.author,
                difficulty: String(result.difficulty),
                canonRepr: result.canonRepr,
                editorOpen: false,
              })}
              onCancel={() => onChange({ editorOpen: false })}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** The photo with the board's cells as tap targets and its labels drawn on. */
function PhotoWithLabels({
  board: b, roleOf, onTapCell,
}: {
  board: Board;
  roleOf: (l: RelayLabel) => "in" | "out" | undefined;
  onTapCell: (r: number, c: number) => void;
}) {
  const pts = (corners: [number, number][]) => corners.map(([x, y]) => `${x * b.scale},${y * b.scale}`).join(" ");
  const centre = (corners: [number, number][]) => [
    (corners.reduce((s, p) => s + p[0], 0) / 4) * b.scale,
    (corners.reduce((s, p) => s + p[1], 0) / 4) * b.scale,
  ];
  const cellSize = b.grid ? Math.abs(b.grid.cells[0][0][1][0] - b.grid.cells[0][0][0][0]) * b.scale : 0;
  return (
    <div style={{ position: "relative", width: "100%" }}>
      <img src={b.url} alt={b.name} style={{ width: "100%", display: "block", borderRadius: 4 }} />
      {b.grid && (
        <svg viewBox={`0 0 ${b.width} ${b.height}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
          {b.grid.cells.map((row, r) =>
            row.map((corners, c) => {
              const label = b.labels.find((l) => l.r === r && l.c === c);
              const role = label && roleOf(label);
              const [x, y] = centre(corners);
              return (
                <g key={`${r},${c}`} onClick={() => onTapCell(r, c)} style={{ cursor: "pointer" }}>
                  <polygon
                    points={pts(corners)}
                    fill={label ? (role === "in" ? "rgba(66,165,245,0.35)" : "rgba(255,167,38,0.4)") : "transparent"}
                    stroke={label ? (role === "in" ? "#1565c0" : "#e65100") : "none"}
                    strokeWidth={Math.max(2, cellSize * 0.06)}
                  />
                  {label && (
                    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={cellSize * 0.6} fontWeight="bold" fill={role === "in" ? "#0d47a1" : "#bf360c"}>
                      {label.label}
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>
      )}
    </div>
  );
}
