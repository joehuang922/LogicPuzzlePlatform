import { useState, useEffect, useRef } from "react";
import { unzip } from "fflate";
import { parseImage, createPuzzle, isGateTimeout, PuzzleType, Collection, sortPuzzleTypes } from "../api/client";
import OverrideGateButton from "./OverrideGateButton";
import { extractBase64, blobToDataUrl } from "../utils/image";
import { cardStyle, fieldStyle, inputStyle, errorStyle } from "../styles/admin";
import { DIFFICULTY_OPTIONS } from "../constants";
import CanonPreview from "./CanonPreview";
import PuzzleEditorModal, { hasVisualEditor } from "./PuzzleEditorModal";
import NonogramParseCheck, { checkMarks } from "./NonogramParseCheck";
import { NonogramCheck, asNonogramCanon, checkParsedNonogram } from "../utils/parsedNonogramRepair";
import { relayLabelNotice } from "../utils/relay";

/** Puzzle type id of Nonogram, whose parse gets the clue self-check. */
const NONOGRAM_TYPE = 6;

const MAX_IMAGES = 50;
const PARSE_CONCURRENCY = 3;
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp"]);

interface BatchItem {
  id: string;
  filename: string;
  thumbnailUrl: string;
  dataUrl: string;
  status: "pending" | "parsing" | "success" | "error";
  error?: string;
  canonRepr?: string;
  title: string;
  author: string;
  difficulty: number;
  // The admin picked this item's difficulty; a parsed one no longer replaces it.
  difficultyEdited?: boolean;
  checked: boolean;
  editorOpen: boolean;
  // Outcome of "Create All" for this item: the new puzzle id, or the API's rejection
  // (gateTimedOut when it was only the solver timing out, which can be overridden).
  createdId?: string;
  createError?: string;
  gateTimedOut?: boolean;
  // The admin overrode that timeout: the next "Create All" sends allowUnverified.
  // Cleared by a canon edit, so changed clues get checked again.
  allowUnverified?: boolean;
  // Nonogram: the parse self-check (misread clues found and fixed by line logic).
  nonogramCheck?: NonogramCheck | null;
  // Relay label cells the parse found and left blank (see utils/relay).
  relayNotice?: string | null;
}

function computeDimensions(typeId: number, canon: Record<string, unknown>): { w?: number; h?: number } {
  // Sudoku family: N x N, N = the hints' side (9 by default; 6x6 minis, 16x16 ...).
  if (typeId === 1 || typeId === 29 || typeId === 52 || typeId === 53 || typeId === 63 || typeId === 64 || typeId === 65 || typeId === 66 || typeId === 67 || typeId === 72) {
    const n = Array.isArray(canon.hints) ? (canon.hints as unknown[]).length : 9;
    return { w: n, h: n };
  }
  if (typeId === 2 && canon.subboards) {
    const subs = canon.subboards as { x: number; y: number }[];
    return {
      w: Math.max(...subs.map((b) => b.x)) + 9,
      h: Math.max(...subs.map((b) => b.y)) + 9,
    };
  }
  if ((typeId === 3 || typeId === 4 || typeId === 5 || typeId === 7 || typeId === 8 || typeId === 9 || typeId === 10 || typeId === 11 || typeId === 12 || typeId === 13 || typeId === 14 || typeId === 16 || typeId === 17 || typeId === 18 || typeId === 22 || typeId === 24 || typeId === 25 || typeId === 26 || typeId === 27 || typeId === 30 || typeId === 31 || typeId === 32 || typeId === 33 || typeId === 34 || typeId === 35 || typeId === 40 || typeId === 41 || typeId === 42 || typeId === 46 || typeId === 47 || typeId === 51 || typeId === 54 || typeId === 57 || typeId === 60 || typeId === 61 || typeId === 62 || typeId === 68 || typeId === 69 || typeId === 70 || typeId === 73 || typeId === 74 || typeId === 75 || typeId === 77 || typeId === 79) && canon.cells) {
    const cells = canon.cells as unknown[][];
    return { h: cells.length, w: (cells[0] as unknown[]).length };
  }
  if ((typeId === 6 || typeId === 71) && canon.rowClues) {
    const rowClues = canon.rowClues as unknown[];
    const colClues = canon.colClues as unknown[];
    return { h: rowClues.length, w: colClues.length };
  }
  if ((typeId === 15 || typeId === 23 || typeId === 78) && canon.grids) {
    const grids = canon.grids as { h: unknown[][]; v: unknown[][] };
    return { h: grids.h.length + 1, w: (grids.v[0] as unknown[]).length + 1 };
  }
  if (typeId === 19 && canon.lakes) {
    const lakes = canon.lakes as unknown[][];
    return { h: lakes.length, w: (lakes[0] as unknown[]).length };
  }
  if (typeId === 20 && typeof canon.width === "number" && typeof canon.height === "number") {
    return { w: canon.width as number, h: canon.height as number };
  }
  if ((typeId === 21 || typeId === 28 || typeId === 36 || typeId === 44 || typeId === 45 || typeId === 48 || typeId === 49 || typeId === 50 || typeId === 55 || typeId === 56 || typeId === 76) && typeof canon.width === "number" && typeof canon.height === "number") {
    return { w: canon.width as number, h: canon.height as number };
  }
  // Ore Dango: sized by its lattice of points.
  if (typeId === 58 && Array.isArray(canon.circles)) {
    const circles = canon.circles as unknown[][];
    return { h: circles.length, w: (circles[0] as unknown[]).length };
  }
  // Dot Plate: one more grid point than cells each way.
  if (typeId === 59 && Array.isArray(canon.dots)) {
    const dots = canon.dots as unknown[][];
    return { h: dots.length - 1, w: (dots[0] as unknown[]).length - 1 };
  }
  // Whimsical Knight (dot lattice), Omino Tree, Minus Room and Mannequin Gate 2 (cells): sized by rows / cols.
  if ((typeId === 37 || typeId === 38 || typeId === 39 || typeId === 43) && typeof canon.cols === "number" && typeof canon.rows === "number") {
    return { w: canon.cols as number, h: canon.rows as number };
  }
  return {};
}

function BatchItemRow({
  item,
  puzzleType,
  puzzleTypes,
  onToggleCheck,
  onRemove,
  onRetry,
  onTitleChange,
  onAuthorChange,
  onDifficultyChange,
  onCanonChange,
  onToggleEditor,
  onOverrideGate,
  overrideDisabled,
  onCheckChange,
  onRecheck,
}: {
  item: BatchItem;
  puzzleType: number;
  puzzleTypes: PuzzleType[];
  onToggleCheck: () => void;
  onRemove: () => void;
  onRetry: () => void;
  onTitleChange: (t: string) => void;
  onAuthorChange: (a: string) => void;
  onDifficultyChange: (d: number) => void;
  onCanonChange: (json: string) => void;
  onToggleEditor: () => void;
  onOverrideGate: () => void;
  overrideDisabled: boolean;
  onCheckChange: (check: NonogramCheck | null) => void;
  onRecheck: (json: string) => void;
}) {
  const typeName = puzzleTypes.find((pt) => pt.id === puzzleType)?.name;
  const hasEditor = hasVisualEditor(typeName);

  return (
    <div style={{ border: "1px solid #eee", borderRadius: 6, padding: "0.75rem", background: item.editorOpen ? "#fffbe6" : "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
        <input
          type="checkbox"
          checked={item.checked}
          onChange={onToggleCheck}
          disabled={item.status !== "success"}
        />
        <img
          src={item.thumbnailUrl}
          alt={item.filename}
          style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 4, border: "1px solid #ddd" }}
        />
        <span style={{ fontSize: "0.8rem", fontFamily: "monospace", minWidth: 120 }}>{item.filename}</span>

        {item.status === "pending" && (
          <span style={{ fontSize: "0.8rem", color: "#999" }}>Pending</span>
        )}
        {item.status === "parsing" && (
          <span style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
            <span style={{ display: "inline-block", width: 12, height: 12, border: "2px solid #333", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
            <span style={{ fontSize: "0.8rem" }}>Parsing...</span>
          </span>
        )}
        {item.status === "success" && (
          <span style={{ color: "green", fontSize: "0.85rem", fontWeight: "bold" }}>✓</span>
        )}
        {item.createdId && (
          <span style={{ color: "green", fontSize: "0.8rem" }}>Created</span>
        )}
        {item.status === "error" && (
          <span style={{ color: "red", fontSize: "0.8rem", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={item.error}>
            ✗ {item.error}
          </span>
        )}

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          {item.status === "success" && (
            <input
              style={{ ...inputStyle, fontSize: "0.75rem", padding: "0.2rem", width: 120 }}
              placeholder="Title"
              value={item.title}
              onChange={(e) => onTitleChange(e.target.value)}
            />
          )}
          {item.status === "success" && (
            <input
              style={{ ...inputStyle, fontSize: "0.75rem", padding: "0.2rem", width: 100 }}
              placeholder="Author"
              value={item.author}
              onChange={(e) => onAuthorChange(e.target.value)}
            />
          )}
          {item.status === "success" && (
            <select
              style={{ ...inputStyle, fontSize: "0.75rem", padding: "0.2rem" }}
              value={item.difficulty}
              onChange={(e) => onDifficultyChange(Number(e.target.value))}
            >
              {DIFFICULTY_OPTIONS.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
          )}
          {item.status === "success" && hasEditor && (
            <button
              type="button"
              onClick={onToggleEditor}
              style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem", border: "1px solid #4a90d9", borderRadius: 3, background: item.editorOpen ? "#4a90d9" : "#f0f7ff", color: item.editorOpen ? "#fff" : "#4a90d9", cursor: "pointer" }}
            >
              Edit
            </button>
          )}
          {item.status === "error" && (
            <button
              type="button"
              onClick={onRetry}
              style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem", border: "1px solid #e8a020", borderRadius: 3, background: "#fffbe6", cursor: "pointer" }}
            >
              Retry
            </button>
          )}
          <button
            type="button"
            onClick={onRemove}
            style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem", border: "1px solid #ccc", borderRadius: 3, background: "#fff", cursor: "pointer", color: "#999" }}
          >
            ✗
          </button>
        </div>
      </div>

      {item.createError && (
        <div style={{ marginTop: "0.5rem", marginLeft: 80, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ color: "red", fontSize: "0.8rem" }}>✗ {item.createError}</span>
          {item.gateTimedOut && (
            <OverrideGateButton
              onClick={onOverrideGate}
              disabled={overrideDisabled}
              style={{ padding: "0.2rem 0.5rem", fontSize: "0.7rem", borderRadius: 3 }}
            />
          )}
        </div>
      )}

      {item.status === "success" && item.relayNotice && (
        <div style={{ marginTop: "0.5rem", marginLeft: 80, color: "#b26a00", fontSize: "0.8rem" }}>
          {item.relayNotice}
        </div>
      )}

      {item.allowUnverified && !item.createdId && (
        <div style={{ marginTop: "0.5rem", marginLeft: 80, color: "#b26a00", fontSize: "0.8rem" }}>
          Solver check overridden: "Create All" will create it unverified.
        </div>
      )}

      {item.status === "success" && item.canonRepr && puzzleType === NONOGRAM_TYPE && item.nonogramCheck && (
        <div style={{ marginTop: "0.5rem", marginLeft: 80 }}>
          <NonogramParseCheck
            check={item.nonogramCheck}
            canonRepr={item.canonRepr}
            onCanonChange={onCanonChange}
            onCheckChange={onCheckChange}
            onRecheck={onRecheck}
            compact
          />
        </div>
      )}

      {item.status === "success" && !item.editorOpen && item.canonRepr && (
        <div style={{ marginTop: "0.5rem", marginLeft: 80 }}>
          <CanonPreview
            puzzleType={puzzleType}
            canonRepr={item.canonRepr}
            nonogramMarks={puzzleType === NONOGRAM_TYPE ? checkMarks(item.nonogramCheck ?? null) : undefined}
          />
        </div>
      )}

      {item.editorOpen && item.canonRepr && (
        <PuzzleEditorModal
          puzzleType={puzzleType}
          puzzleTypes={puzzleTypes}
          imageUrl={item.dataUrl}
          initialCanon={item.canonRepr}
          initialTitle={item.title}
          initialAuthor={item.author}
          initialDifficulty={item.difficulty}
          showAuthor={true}
          showCollection={false}
          onDone={(result) => {
            onTitleChange(result.title);
            onAuthorChange(result.author);
            onDifficultyChange(result.difficulty);
            onCanonChange(result.canonRepr);
            onToggleEditor();
          }}
          onCancel={onToggleEditor}
        />
      )}
    </div>
  );
}

export default function BatchUploadForm({
  puzzleTypes,
  collections,
}: {
  puzzleTypes: PuzzleType[];
  collections: Collection[];
}) {
  const [puzzleType, setPuzzleType] = useState("");
  const [defaultDifficulty, setDefaultDifficulty] = useState("3");
  const [srcCollection, setSrcCollection] = useState("");
  const [items, setItems] = useState<BatchItem[]>([]);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createProgress, setCreateProgress] = useState({ done: 0, total: 0 });
  const [createResult, setCreateResult] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const successCount = items.filter((i) => i.status === "success").length;
  const errorCount = items.filter((i) => i.status === "error").length;
  const parsingCount = items.filter((i) => i.status === "parsing").length;
  const checkedCount = items.filter((i) => i.checked).length;

  function updateItem(id: string, patch: Partial<BatchItem>) {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  // Each item's latest check, so a superseded one (a recheck, a retry) is dropped.
  const checkSeq = useRef(new Map<string, number>());

  /** Nonogram parse self-check for one item; its fixes apply only if the clues are unchanged since. */
  async function checkItem(itemId: string, json: string) {
    let canon = null;
    try {
      canon = asNonogramCanon(JSON.parse(json));
    } catch {
      canon = null;
    }
    if (!canon) return;
    const seq = (checkSeq.current.get(itemId) ?? 0) + 1;
    checkSeq.current.set(itemId, seq);
    const current = () => checkSeq.current.get(itemId) === seq;
    updateItem(itemId, { nonogramCheck: { kind: "running", progress: "" } });
    const out = await checkParsedNonogram(canon, (progress) => {
      if (current()) updateItem(itemId, { nonogramCheck: { kind: "running", progress } });
    });
    if (!current()) return;
    setItems((prev) => prev.map((item) => {
      if (item.id !== itemId) return item;
      if (item.canonRepr !== json) return { ...item, nonogramCheck: null };
      return {
        ...item,
        canonRepr: out.check.kind === "fixed" ? JSON.stringify(out.canon, null, 2) : item.canonRepr,
        nonogramCheck: out.check,
        allowUnverified: out.check.kind === "fixed" ? false : item.allowUnverified,
      };
    }));
  }

  async function handleZipUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!puzzleType) {
      setExtractError("Select a puzzle type before uploading.");
      return;
    }

    setExtractError(null);
    setExtracting(true);
    setCreateResult(null);

    try {
      const buffer = await file.arrayBuffer();
      const files = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
        unzip(new Uint8Array(buffer), (err, result) => {
          if (err) reject(new Error("Failed to extract zip: " + err.message));
          else resolve(result);
        });
      });

      const imageEntries = Object.entries(files).filter(([name]) => {
        if (name.startsWith("__MACOSX/") || name.startsWith(".")) return false;
        const ext = name.split(".").pop()?.toLowerCase() || "";
        return IMAGE_EXTENSIONS.has(ext);
      });

      if (imageEntries.length === 0) {
        setExtractError("No image files found in the zip.");
        setExtracting(false);
        return;
      }

      let truncated = false;
      let entries = imageEntries;
      if (entries.length > MAX_IMAGES) {
        entries = entries.slice(0, MAX_IMAGES);
        truncated = true;
      }

      // Revoke old URLs
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = [];

      const newItems: BatchItem[] = entries.map(([name, data], idx) => {
        const blob = new Blob([data]);
        const url = URL.createObjectURL(blob);
        objectUrlsRef.current.push(url);
        const filename = name.split("/").pop() || name;
        return {
          id: `${idx}-${filename}`,
          filename,
          thumbnailUrl: url,
          dataUrl: "",
          status: "pending" as const,
          title: "",
          author: "",
          difficulty: Number(defaultDifficulty),
          checked: true,
          editorOpen: false,
        };
      });

      setItems(newItems);
      setExtracting(false);

      if (truncated) {
        setExtractError(`Zip contained more than ${MAX_IMAGES} images. Only the first ${MAX_IMAGES} were loaded.`);
      }

      // Start parsing
      parseAll(newItems, entries);
    } catch (err: unknown) {
      setExtractError(err instanceof Error ? err.message : "Failed to extract zip");
      setExtracting(false);
    }
  }

  async function parseAll(itemList: BatchItem[], entries: [string, Uint8Array][]) {
    const queue = [...itemList.map((item, idx) => ({ item, data: entries[idx][1] }))];
    let active = 0;
    let queueIdx = 0;

    function processNext(): Promise<void> {
      if (queueIdx >= queue.length) return Promise.resolve();
      const current = queue[queueIdx];
      queueIdx++;
      active++;

      return parseSingleItem(current.item.id, current.data).finally(() => {
        active--;
        return processNext();
      });
    }

    const workers = Array.from({ length: Math.min(PARSE_CONCURRENCY, queue.length) }, () => processNext());
    await Promise.all(workers);
  }

  async function parseSingleItem(itemId: string, data: Uint8Array) {
    updateItem(itemId, { status: "parsing" });

    try {
      const blob = new Blob([data]);
      const dataUrl = await blobToDataUrl(blob);
      const base64 = extractBase64(dataUrl);
      const scale = collections.find((c) => String(c.id) === srcCollection)?.effectiveDifficultyScale;
      const res = await parseImage(base64, Number(puzzleType), scale);

      // Pre-fill title/author/difficulty from the scan, but never overwrite what the
      // admin entered. An unreadable difficulty keeps the batch default.
      const parsedJson = JSON.stringify(res.canon, null, 2);
      setItems((prev) => prev.map((item) => item.id === itemId ? {
        ...item,
        status: "success",
        canonRepr: parsedJson,
        nonogramCheck: null,
        relayNotice: relayLabelNotice(res.relayLabels),
        dataUrl,
        error: undefined,
        title: item.title || res.metadata?.title || "",
        author: item.author || res.metadata?.author || "",
        difficulty: !item.difficultyEdited && res.metadata?.difficulty ? res.metadata.difficulty : item.difficulty,
      } : item));
      if (Number(puzzleType) === NONOGRAM_TYPE) void checkItem(itemId, parsedJson);
    } catch (err: unknown) {
      updateItem(itemId, {
        status: "error",
        error: err instanceof Error ? err.message : "Parse failed",
      });
    }
  }

  async function handleRetry(itemId: string) {
    const item = items.find((i) => i.id === itemId);
    if (!item) return;

    // Re-read the blob from the thumbnail URL
    updateItem(itemId, { status: "parsing", error: undefined });

    try {
      const response = await fetch(item.thumbnailUrl);
      const blob = await response.blob();
      const data = new Uint8Array(await blob.arrayBuffer());
      await parseSingleItem(itemId, data);
    } catch (err: unknown) {
      updateItem(itemId, {
        status: "error",
        error: err instanceof Error ? err.message : "Retry failed",
      });
    }
  }

  // POST one item and record the outcome on it. A created item is unchecked so a
  // second "Create All" doesn't register it twice. Returns whether it was created.
  async function createItem(item: BatchItem, allowUnverified: boolean): Promise<boolean> {
    try {
      const canon = JSON.parse(item.canonRepr!);
      const typeId = Number(puzzleType);
      const { w, h } = computeDimensions(typeId, canon);

      const res = await createPuzzle({
        puzzleType: typeId,
        difficulty: item.difficulty,
        canonRepr: canon,
        title: item.title.trim() || undefined,
        author: item.author.trim() || undefined,
        width: w,
        height: h,
        ...(srcCollection ? { srcCollection: Number(srcCollection) } : {}),
        ...(allowUnverified ? { allowUnverified: true } : {}),
      });
      updateItem(item.id, { createdId: res.id, createError: undefined, gateTimedOut: false, checked: false });
      return true;
    } catch (err: unknown) {
      updateItem(item.id, {
        createError: err instanceof Error ? err.message : "Create failed",
        gateTimedOut: isGateTimeout(err),
      });
      return false;
    }
  }

  // Dismiss a rejection that was only the solver timing out. Nothing is sent: the next
  // "Create All" POSTs the item with allowUnverified (stored as "unknown", flagged).
  function handleOverrideGate(itemId: string) {
    updateItem(itemId, { createError: undefined, gateTimedOut: false, allowUnverified: true, checked: true });
  }

  async function handleCreateAll() {
    const toCreate = items.filter((i) => i.checked && i.status === "success" && i.canonRepr && !i.createdId);
    if (toCreate.length === 0) return;

    setCreating(true);
    setCreateProgress({ done: 0, total: toCreate.length });
    setCreateResult(null);

    let created = 0;
    let failed = 0;

    for (const item of toCreate) {
      if (await createItem(item, !!item.allowUnverified)) created++;
      else failed++;
      setCreateProgress({ done: created + failed, total: toCreate.length });
    }

    setCreating(false);
    setCreateResult(
      failed === 0
        ? `Successfully created ${created} puzzle(s).`
        : `Created ${created}, failed ${failed} out of ${toCreate.length}.`
    );
  }

  function handleSelectAll() {
    setItems((prev) => prev.map((item) => item.status === "success" ? { ...item, checked: true } : item));
  }

  function handleDeselectAll() {
    setItems((prev) => prev.map((item) => ({ ...item, checked: false })));
  }

  function handlePuzzleTypeChange(newType: string) {
    if (items.length > 0 && newType !== puzzleType) {
      if (!window.confirm("Changing puzzle type will clear all current items. Continue?")) return;
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current = [];
      setItems([]);
    }
    setPuzzleType(newType);
  }

  return (
    <div style={cardStyle}>
      <h2>Batch Upload</h2>

      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", marginBottom: "1rem" }}>
        <div style={fieldStyle}>
          <label style={{ fontSize: "0.8rem", fontWeight: "bold" }}>Puzzle type *</label>
          <select style={inputStyle} value={puzzleType} onChange={(e) => handlePuzzleTypeChange(e.target.value)}>
            <option value="">— Select —</option>
            {sortPuzzleTypes(puzzleTypes).map((pt) => (
              <option key={pt.id} value={pt.id}>{pt.jpLabel}</option>
            ))}
          </select>
        </div>
        <div style={fieldStyle}>
          <label style={{ fontSize: "0.8rem", fontWeight: "bold" }}>Default difficulty</label>
          <select style={inputStyle} value={defaultDifficulty} onChange={(e) => setDefaultDifficulty(e.target.value)}>
            {DIFFICULTY_OPTIONS.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
        </div>
        <div style={fieldStyle}>
          <label style={{ fontSize: "0.8rem", fontWeight: "bold" }}>Source collection</label>
          <select style={inputStyle} value={srcCollection} onChange={(e) => setSrcCollection(e.target.value)}>
            <option value="">— None —</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.sealed ? " (sealed)" : ""}</option>
            ))}
          </select>
        </div>
      </div>

      <div style={{ border: "1px dashed #aaa", borderRadius: 8, padding: "1rem", background: "#fafafa", marginBottom: "1rem" }}>
        <label style={{ fontWeight: "bold", marginBottom: "0.5rem", display: "block" }}>
          Upload ZIP file
        </label>
        <p style={{ fontSize: "0.8rem", color: "#666", margin: "0 0 0.5rem" }}>
          Upload a .zip containing up to {MAX_IMAGES} puzzle images. Select puzzle type first.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip"
          onChange={handleZipUpload}
          disabled={extracting || !puzzleType || parsingCount > 0}
        />
        {extracting && (
          <div style={{ marginTop: "0.5rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid #333", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
            <span style={{ fontSize: "0.85rem" }}>Extracting zip...</span>
          </div>
        )}
        {extractError && <p style={{ ...errorStyle, marginTop: "0.5rem" }}>{extractError}</p>}
      </div>

      {items.length > 0 && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", padding: "0.5rem 0.75rem", background: "#f0f7ff", borderRadius: 6 }}>
            <div style={{ display: "flex", gap: "1rem", fontSize: "0.85rem" }}>
              <span>{items.length} image(s)</span>
              {successCount > 0 && <span style={{ color: "green" }}>✓ {successCount} parsed</span>}
              {parsingCount > 0 && <span style={{ color: "#666" }}>⟳ {parsingCount} parsing</span>}
              {errorCount > 0 && <span style={{ color: "red" }}>✗ {errorCount} failed</span>}
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button
                type="button"
                onClick={handleSelectAll}
                style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem", border: "1px solid #ccc", borderRadius: 3, cursor: "pointer" }}
              >
                Select All
              </button>
              <button
                type="button"
                onClick={handleDeselectAll}
                style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem", border: "1px solid #ccc", borderRadius: 3, cursor: "pointer" }}
              >
                Deselect All
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxHeight: 600, overflowY: "auto", marginBottom: "1rem" }}>
            {items.map((item) => (
              <BatchItemRow
                key={item.id}
                item={item}
                puzzleType={Number(puzzleType)}
                puzzleTypes={puzzleTypes}
                onToggleCheck={() => updateItem(item.id, { checked: !item.checked })}
                onRemove={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                onRetry={() => handleRetry(item.id)}
                onOverrideGate={() => handleOverrideGate(item.id)}
                overrideDisabled={creating}
                onTitleChange={(t) => updateItem(item.id, { title: t })}
                onAuthorChange={(a) => updateItem(item.id, { author: a })}
                onDifficultyChange={(d) => updateItem(item.id, { difficulty: d, difficultyEdited: true })}
                onCanonChange={(json) => updateItem(item.id, { canonRepr: json, allowUnverified: false })}
                onToggleEditor={() => updateItem(item.id, { editorOpen: !item.editorOpen })}
                onCheckChange={(check) => updateItem(item.id, { nonogramCheck: check })}
                onRecheck={(json) => void checkItem(item.id, json)}
              />
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <button
              type="button"
              onClick={handleCreateAll}
              disabled={creating || checkedCount === 0 || parsingCount > 0}
              style={{ padding: "0.5rem 1.25rem", fontSize: "0.9rem", background: checkedCount > 0 ? "#4a90d9" : "#ccc", color: "#fff", border: "none", borderRadius: 4, cursor: checkedCount > 0 ? "pointer" : "default" }}
            >
              {creating
                ? `Creating... (${createProgress.done}/${createProgress.total})`
                : `Create Selected (${checkedCount})`}
            </button>
            {createResult && (
              <span style={{ fontSize: "0.85rem", color: createResult.includes("failed") ? "red" : "green" }}>
                {createResult}
              </span>
            )}
          </div>
        </>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
