import { useEffect, useState, useRef, FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  listPuzzleTypes,
  sortPuzzleTypes,
  listCollections,
  sortCollections,
  listPuzzles,
  createCollection,
  updateCollection,
  listPublishers,
  createPublisher,
  updatePublisher,
  deletePublisher,
  Publisher,
  MIN_DIFFICULTY_SCALE,
  MAX_DIFFICULTY_SCALE,
  creationTargets,
  createPuzzle,
  updatePuzzle,
  deletePuzzle,
  parseImage,
  uploadImage,
  PuzzleType,
  Collection,
  Puzzle,
  isGateTimeout,
} from "../api/client";
import PuzzleEditorModal, { hasVisualEditor } from "../components/PuzzleEditorModal";
import CanonPreview from "../components/CanonPreview";
import NonogramParseCheck, { checkMarks } from "../components/NonogramParseCheck";
import { NonogramCheck, asNonogramCanon, checkParsedNonogram } from "../utils/parsedNonogramRepair";
import { NonogramCanon } from "../types/canon";
import BatchUploadForm from "../components/BatchUploadForm";
import SealedTag from "../components/SealedTag";
import OverrideGateButton from "../components/OverrideGateButton";
import { extractBase64 } from "../utils/image";
import { normalizeTitles, patternError, suggestPattern, TitleChange } from "../utils/titleNormalize";
import { runLimited, withRetry } from "../utils/runLimited";
import { cardStyle, fieldStyle, inputStyle, errorStyle } from "../styles/admin";
import { DIFFICULTY_OPTIONS, DIFFICULTY_LABELS } from "../constants";
import { sizeLabel, sizeSortValue } from "../utils/puzzleBrowse";
import { relayLabelNotice } from "../utils/relay";

/** Puzzle type id of Nonogram, whose parse gets the clue self-check. */
const NONOGRAM_TYPE = 6;

/** Cover image: a URL to paste, or a file upload that fills the URL in, plus a preview. */
function CoverField({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      onChange(await uploadImage(file));
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div style={fieldStyle}>
      <label>Cover image</label>
      <input
        style={inputStyle}
        placeholder="Paste a URL or upload a file below"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.35rem" }}>
        <input type="file" accept="image/*" onChange={handleCoverUpload} disabled={uploading} />
        {uploading && <span style={{ fontSize: "0.8rem", color: "#666" }}>Uploading…</span>}
      </div>
      {uploadError && <span style={errorStyle}>{uploadError}</span>}
      {value && !uploading && (
        <img
          src={value}
          alt="Cover preview"
          style={{ marginTop: "0.5rem", maxWidth: 120, maxHeight: 160, border: "1px solid #ddd", borderRadius: 4 }}
        />
      )}
    </div>
  );
}

/** The difficulty scale typed in a field: "" is none, else a whole number in range. */
function scaleInput(text: string): { value: number | null } | { error: string } {
  const t = text.trim();
  if (!t) return { value: null };
  const n = Number(t);
  if (!Number.isInteger(n) || n < MIN_DIFFICULTY_SCALE || n > MAX_DIFFICULTY_SCALE) {
    return { error: `Difficulty scale must be a whole number from ${MIN_DIFFICULTY_SCALE} to ${MAX_DIFFICULTY_SCALE}` };
  }
  return { value: n };
}

const SCALE_HELP =
  "How many difficulty levels the source prints (5 for ★★☆☆☆, 10 for Lv.7/10). " +
  "The parser uses it when a page shows the level but not the maximum.";

/**
 * The publisher picker and difficulty scale field shared by the collection
 * forms. An empty scale inherits the picked publisher's, shown as the placeholder.
 */
function PublisherScaleFields({
  publishers,
  publisherId,
  onPublisherId,
  scale,
  onScale,
}: {
  publishers: Publisher[];
  publisherId: string;
  onPublisherId: (id: string) => void;
  scale: string;
  onScale: (text: string) => void;
}) {
  const inherited = publishers.find((p) => String(p.id) === publisherId)?.difficultyScale;
  return (
    <>
      <div style={fieldStyle}>
        <label>Publisher</label>
        <select style={inputStyle} value={publisherId} onChange={(e) => onPublisherId(e.target.value)}>
          <option value="">— None —</option>
          {publishers.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      <div style={fieldStyle}>
        <label>Difficulty scale</label>
        <input
          style={{ ...inputStyle, width: 120 }}
          inputMode="numeric"
          value={scale}
          placeholder={inherited ? `${inherited} (publisher)` : "none"}
          onChange={(e) => onScale(e.target.value)}
        />
        <span style={{ fontSize: "0.8rem", color: "#666" }}>
          {SCALE_HELP} Leave empty to use the publisher's.
        </span>
      </div>
    </>
  );
}

/**
 * Add, rename and delete publishers, and set each one's difficulty scale. A
 * publisher with collections can't be deleted: move them first.
 */
function PublisherManager({ publishers, onChanged }: { publishers: Publisher[]; onChanged: () => void }) {
  const [name, setName] = useState("");
  const [scale, setScale] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editScale, setEditScale] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Name is required");
    const parsed = scaleInput(scale);
    if ("error" in parsed) return setError(parsed.error);
    if (await run(() => createPublisher({ name: name.trim(), difficultyScale: parsed.value }))) {
      setName("");
      setScale("");
    }
  }

  function startEdit(p: Publisher) {
    setEditId(p.id);
    setEditName(p.name);
    setEditScale(p.difficultyScale ? String(p.difficultyScale) : "");
    setError(null);
  }

  async function save() {
    if (editId === null) return;
    if (!editName.trim()) return setError("Name is required");
    const parsed = scaleInput(editScale);
    if ("error" in parsed) return setError(parsed.error);
    if (await run(() => updatePublisher(editId, { name: editName.trim(), difficultyScale: parsed.value }))) {
      setEditId(null);
    }
  }

  const cell = { padding: "0.4rem 0.5rem", borderBottom: "1px solid #eee" };
  return (
    <div style={cardStyle}>
      <h2>Publishers</h2>
      <p style={{ fontSize: "0.85rem", color: "#666", marginTop: 0 }}>
        {SCALE_HELP} Each collection uses its publisher's scale unless it sets its own.
      </p>
      <table style={{ borderCollapse: "collapse", width: "100%", marginBottom: "0.75rem" }}>
        <thead>
          <tr style={{ textAlign: "left" }}>
            <th style={cell}>Name</th>
            <th style={cell}>Difficulty scale</th>
            <th style={cell}>Collections</th>
            <th style={cell} />
          </tr>
        </thead>
        <tbody>
          {publishers.map((p) =>
            editId === p.id ? (
              <tr key={p.id}>
                <td style={cell}>
                  <input style={inputStyle} value={editName} onChange={(e) => setEditName(e.target.value)} />
                </td>
                <td style={cell}>
                  <input
                    style={{ ...inputStyle, width: 80 }}
                    inputMode="numeric"
                    value={editScale}
                    placeholder="none"
                    onChange={(e) => setEditScale(e.target.value)}
                  />
                </td>
                <td style={cell}>{p.collectionCount}</td>
                <td style={{ ...cell, whiteSpace: "nowrap" }}>
                  <button type="button" disabled={busy} onClick={save}>Save</button>{" "}
                  <button type="button" disabled={busy} onClick={() => setEditId(null)}>Cancel</button>
                </td>
              </tr>
            ) : (
              <tr key={p.id}>
                <td style={cell}>{p.name}</td>
                <td style={cell}>{p.difficultyScale ?? "—"}</td>
                <td style={cell}>{p.collectionCount}</td>
                <td style={{ ...cell, whiteSpace: "nowrap" }}>
                  <button type="button" disabled={busy} onClick={() => startEdit(p)}>Edit</button>{" "}
                  <button
                    type="button"
                    disabled={busy || p.collectionCount > 0}
                    title={p.collectionCount > 0 ? "Move its collections to another publisher first" : undefined}
                    onClick={() => run(() => deletePublisher(p.id))}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            )
          )}
        </tbody>
      </table>
      <form onSubmit={add} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap" }}>
        <div style={fieldStyle}>
          <label>New publisher</label>
          <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div style={fieldStyle}>
          <label>Difficulty scale</label>
          <input
            style={{ ...inputStyle, width: 80 }}
            inputMode="numeric"
            value={scale}
            placeholder="none"
            onChange={(e) => setScale(e.target.value)}
          />
        </div>
        <button type="submit" disabled={busy} style={{ padding: "0.5rem 1rem" }}>Add</button>
      </form>
      {error && <span style={errorStyle}>{error}</span>}
    </div>
  );
}

function CollectionForm({ publishers, onCreated }: { publishers: Publisher[]; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [publisherId, setPublisherId] = useState("");
  const [scale, setScale] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [coverSrc, setCoverSrc] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name is required";
    const parsed = scaleInput(scale);
    if ("error" in parsed) errs.scale = parsed.error;
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSuccess(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const parsed = scaleInput(scale);
      const res = await createCollection({
        name: name.trim(),
        publisherId: publisherId ? Number(publisherId) : undefined,
        difficultyScale: "value" in parsed && parsed.value ? parsed.value : undefined,
        publishAt: publishAt || undefined,
        coverSrc: coverSrc.trim() || undefined,
      });
      setSuccess(`Collection created (id: ${res.id})`);
      setName("");
      setPublisherId("");
      setScale("");
      setPublishAt("");
      setCoverSrc("");
      setErrors({});
      onCreated();
    } catch (err: unknown) {
      setErrors({ form: err instanceof Error ? err.message : "Failed to create" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={cardStyle}>
      <h2>New Collection</h2>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div style={fieldStyle}>
          <label>Name *</label>
          <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
          {errors.name && <span style={errorStyle}>{errors.name}</span>}
        </div>
        <PublisherScaleFields
          publishers={publishers}
          publisherId={publisherId}
          onPublisherId={setPublisherId}
          scale={scale}
          onScale={setScale}
        />
        {errors.scale && <span style={errorStyle}>{errors.scale}</span>}
        <div style={fieldStyle}>
          <label>Publish date</label>
          <input style={inputStyle} type="date" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
        </div>
        <CoverField value={coverSrc} onChange={setCoverSrc} />
        {errors.form && <span style={errorStyle}>{errors.form}</span>}
        {success && <span style={{ color: "green", fontSize: "0.85rem" }}>{success}</span>}
        <button type="submit" disabled={submitting} style={{ alignSelf: "flex-start", padding: "0.5rem 1rem" }}>
          {submitting ? "Creating..." : "Create Collection"}
        </button>
      </form>
    </div>
  );
}

/**
 * Edit an existing collection: pick one, change any property (cover by URL or
 * upload), and Done saves. "Sealed" lives only here: a sealed collection drops out
 * of every create / move-to picker, and the API refuses puzzles into it.
 */
function EditCollectionForm({
  collections,
  publishers,
  puzzleTypes,
  onSaved,
}: {
  collections: Collection[];
  publishers: Publisher[];
  puzzleTypes: PuzzleType[];
  onSaved: () => void;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [name, setName] = useState("");
  const [publisherId, setPublisherId] = useState("");
  const [scale, setScale] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [coverSrc, setCoverSrc] = useState("");
  const [sealed, setSealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  function pick(id: string) {
    setSelectedId(id);
    setError(null);
    setSuccess(null);
    const c = collections.find((x) => String(x.id) === id);
    setName(c?.name ?? "");
    setPublisherId(c?.publisherId ? String(c.publisherId) : "");
    setScale(c?.difficultyScale ? String(c.difficultyScale) : "");
    setPublishAt(c?.publishAt ? c.publishAt.slice(0, 10) : "");
    setCoverSrc(c?.coverSrc ?? "");
    setSealed(!!c?.sealed);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSuccess(null);
    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    const parsed = scaleInput(scale);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateCollection(Number(selectedId), {
        name: name.trim(),
        publisherId: publisherId ? Number(publisherId) : null,
        difficultyScale: parsed.value,
        publishAt: publishAt || null,
        coverSrc: coverSrc.trim() || null,
        sealed,
      });
      setSuccess(`Saved "${name.trim()}"`);
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={cardStyle}>
      <h2>Edit Collection</h2>
      <div style={{ ...fieldStyle, marginBottom: "0.75rem" }}>
        <label>Collection</label>
        <select style={inputStyle} value={selectedId} onChange={(e) => pick(e.target.value)}>
          <option value="">— Pick a collection —</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.publisher ? `${c.publisher} · ` : ""}{c.name}{c.sealed ? " (sealed)" : ""}
            </option>
          ))}
        </select>
      </div>
      {selectedId && (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <div style={fieldStyle}>
            <label>Name *</label>
            <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <PublisherScaleFields
            publishers={publishers}
            publisherId={publisherId}
            onPublisherId={setPublisherId}
            scale={scale}
            onScale={setScale}
          />
          <div style={fieldStyle}>
            <label>Publish date</label>
            <input style={inputStyle} type="date" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
          </div>
          <CoverField value={coverSrc} onChange={setCoverSrc} />
          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <input type="checkbox" checked={sealed} onChange={(e) => setSealed(e.target.checked)} />
            Sealed
            <span style={{ fontSize: "0.8rem", color: "#666" }}>
              (no new puzzles: hidden from create and move-to pickers)
            </span>
          </label>
          {error && <span style={errorStyle}>{error}</span>}
          {success && <span style={{ color: "green", fontSize: "0.85rem" }}>{success}</span>}
          <button type="submit" disabled={saving} style={{ alignSelf: "flex-start", padding: "0.5rem 1rem" }}>
            {saving ? "Saving..." : "Done"}
          </button>
        </form>
      )}
      {selectedId && <TitleNormalizer key={selectedId} collectionId={Number(selectedId)} puzzleTypes={puzzleTypes} />}
    </div>
  );
}

/**
 * Rewrite a collection's numbered question titles to one pattern with zero-padded
 * numbers ("Q<number>. <text>"), so title sorting reads 01, 02, ..., 10. Suggests
 * the pattern most titles already follow; previews every rename before applying.
 */
// Renames in flight at once; leaves room under the account's 10 concurrent Lambdas.
const RENAME_CONCURRENCY = 3;

function TitleNormalizer({ collectionId, puzzleTypes }: { collectionId: number; puzzleTypes: PuzzleType[] }) {
  const [puzzles, setPuzzles] = useState<Puzzle[] | null>(null);
  const [pattern, setPattern] = useState("");
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const typeLabel = (id: number) => puzzleTypes.find((t) => t.id === id)?.jpLabel ?? `Type ${id}`;

  async function open() {
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await listPuzzles({ srcCollection: collectionId });
      setPuzzles(res.puzzles);
      setPattern(suggestPattern(res.puzzles.map((p) => p.title)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load questions");
    } finally {
      setLoading(false);
    }
  }

  const patternProblem = patternError(pattern);
  const changes: TitleChange[] = puzzles && !patternProblem ? normalizeTitles(puzzles, pattern) : [];
  const renames = changes.filter((c) => c.newTitle !== c.oldTitle);
  const conflicts = changes.filter((c) => c.conflict);

  async function apply() {
    setApplying(true);
    setError(null);
    setSuccess(null);
    // A few at a time, retrying throttles: all at once overruns the account's Lambda
    // concurrency cap and most renames come back 5xx.
    const results = await runLimited(renames, RENAME_CONCURRENCY, (c) =>
      withRetry(() => updatePuzzle(c.id, { title: c.newTitle })),
    );
    const failed = results.filter((r) => r.status === "rejected").length;
    const done = new Map(renames.filter((_, i) => results[i].status === "fulfilled").map((c) => [c.id, c.newTitle]));
    setPuzzles((prev) => prev && prev.map((p) => (done.has(p.id) ? { ...p, title: done.get(p.id)! } : p)));
    if (failed) setError(`${failed} of ${renames.length} renames failed`);
    else setSuccess(`Renamed ${renames.length} question(s)`);
    setApplying(false);
  }

  if (!puzzles) {
    return (
      <div style={{ marginTop: "1rem", borderTop: "1px solid #eee", paddingTop: "0.75rem" }}>
        <button type="button" onClick={open} disabled={loading} style={{ padding: "0.4rem 0.9rem" }}>
          {loading ? "Loading..." : "Normalize titles"}
        </button>
        {error && <span style={{ ...errorStyle, marginLeft: "0.5rem" }}>{error}</span>}
      </div>
    );
  }

  return (
    <div style={{ marginTop: "1rem", borderTop: "1px solid #eee", paddingTop: "0.75rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <h3 style={{ margin: 0 }}>Normalize titles</h3>
      <div style={fieldStyle}>
        <label>Pattern</label>
        <input style={inputStyle} value={pattern} onChange={(e) => setPattern(e.target.value)} />
        <span style={{ fontSize: "0.8rem", color: "#666" }}>
          {"<number>"} is the title's first number, zero-padded to the widest one; {"<text>"} is what follows it.
          Titles without a number are left alone.
        </span>
        {patternProblem && <span style={errorStyle}>{patternProblem}</span>}
      </div>
      {!patternProblem && (
        renames.length === 0 ? (
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#666" }}>All titles already match.</p>
        ) : (
          <table style={{ borderCollapse: "collapse", fontSize: "0.8rem" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #ddd", textAlign: "left" }}>
                <th style={{ padding: "0.25rem" }}>Type</th>
                <th style={{ padding: "0.25rem" }}>Current</th>
                <th style={{ padding: "0.25rem" }}>New</th>
              </tr>
            </thead>
            <tbody>
              {changes
                .filter((c) => c.newTitle !== c.oldTitle || c.conflict)
                .map((c) => (
                  <tr key={c.id} style={{ borderBottom: "1px solid #f0f0f0", background: c.conflict ? "#fde8e8" : undefined }}>
                    <td style={{ padding: "0.25rem" }}>{typeLabel(c.puzzleType)}</td>
                    <td style={{ padding: "0.25rem" }}>{c.oldTitle || "(none)"}</td>
                    <td style={{ padding: "0.25rem" }}>
                      {c.newTitle || "(none)"}
                      {c.conflict && <span style={{ color: "#c00", marginLeft: "0.4rem" }}>duplicate</span>}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )
      )}
      {conflicts.length > 0 && (
        <span style={errorStyle}>
          Some questions of the same type would share a title. Change the pattern or fix those titles first.
        </span>
      )}
      {error && <span style={errorStyle}>{error}</span>}
      {success && <span style={{ color: "green", fontSize: "0.85rem" }}>{success}</span>}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button
          type="button"
          onClick={apply}
          disabled={applying || !!patternProblem || renames.length === 0 || conflicts.length > 0}
          style={{ padding: "0.4rem 0.9rem" }}
        >
          {applying ? "Renaming..." : `Rename ${renames.length}`}
        </button>
        <button type="button" onClick={() => setPuzzles(null)} disabled={applying} style={{ padding: "0.4rem 0.9rem" }}>
          Close
        </button>
      </div>
    </div>
  );
}

function QuestionForm({
  puzzleTypes,
  collections,
}: {
  puzzleTypes: PuzzleType[];
  collections: Collection[];
}) {
  const [puzzleType, setPuzzleType] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [canonRepr, setCanonRepr] = useState("");
  const [srcCollection, setSrcCollection] = useState("");
  const [special, setSpecial] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  // The last create was rejected only because the solver timed out: offer the override.
  const [gateTimedOut, setGateTimedOut] = useState(false);

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  // Relay label cells the parse found and left blank (see utils/relay).
  const [relayNotice, setRelayNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  // Nonogram: the parse self-check (misread clues found and fixed by line logic).
  const [nonogramCheck, setNonogramCheck] = useState<NonogramCheck | null>(null);
  const canonRef = useRef(canonRepr);
  canonRef.current = canonRepr;
  const checkSeq = useRef(0);
  async function runNonogramCheck(json: string) {
    let canon: NonogramCanon | null = null;
    try {
      canon = asNonogramCanon(JSON.parse(json));
    } catch {
      canon = null;
    }
    if (!canon) return;
    const seq = ++checkSeq.current;
    setNonogramCheck({ kind: "running", progress: "" });
    const out = await checkParsedNonogram(canon, (progress) => {
      if (seq === checkSeq.current) setNonogramCheck({ kind: "running", progress });
    });
    if (seq !== checkSeq.current) return;
    // Edited while the check ran: its fixes are for clues no longer there.
    if (canonRef.current !== json) {
      setNonogramCheck(null);
      return;
    }
    if (out.check.kind === "fixed") setCanonRepr(JSON.stringify(out.canon, null, 2));
    setNonogramCheck(out.check);
  }

  const selectedTypeName = puzzleTypes.find((pt) => String(pt.id) === puzzleType)?.name;
  const hasEditor = hasVisualEditor(selectedTypeName);

  function validate(): boolean {
    const errs: Record<string, string> = {};
    if (!puzzleType) errs.puzzleType = "Puzzle type is required";
    if (!difficulty) errs.difficulty = "Difficulty is required";
    if (!canonRepr.trim()) {
      errs.canonRepr = "Canon repr is required";
    } else {
      try {
        JSON.parse(canonRepr);
      } catch {
        errs.canonRepr = "Must be valid JSON";
      }
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await submit(false);
  }

  async function submit(allowUnverified: boolean) {
    setSuccess(null);
    setGateTimedOut(false);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const canon = JSON.parse(canonRepr);
      const typeId = Number(puzzleType);
      let w: number | undefined;
      let h: number | undefined;
      if (typeId === 1 || typeId === 29 || typeId === 52 || typeId === 53 || typeId === 63 || typeId === 64 || typeId === 65 || typeId === 66 || typeId === 67 || typeId === 72) {
        // Sudoku family: N x N, N = the hints' side (9 by default).
        w = Array.isArray(canon.hints) ? canon.hints.length : 9;
        h = w;
      } else if (typeId === 2 && canon.subboards) {
        w = Math.max(...canon.subboards.map((b: { x: number }) => b.x)) + 9;
        h = Math.max(...canon.subboards.map((b: { y: number }) => b.y)) + 9;
      } else if ((typeId === 51 || typeId === 54 || typeId === 60 || typeId === 61 || typeId === 73 || typeId === 74 || typeId === 75) && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 3 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 4 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 5 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if ((typeId === 6 || typeId === 71) && canon.rowClues && canon.colClues) {
        h = canon.rowClues.length;
        w = canon.colClues.length;
      } else if (typeId === 7 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 8 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 9 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 10 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 11 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if ((typeId === 12 || typeId === 62) && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 13 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 14 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 15 && canon.grids) {
        h = canon.grids.h.length + 1;
        w = canon.grids.v[0].length + 1;
      } else if (typeId === 16 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 17 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 18 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 19 && canon.lakes) {
        h = canon.lakes.length;
        w = canon.lakes[0].length;
      } else if (typeId === 20 && canon.width && canon.height) {
        w = canon.width;
        h = canon.height;
      } else if ((typeId === 21 || typeId === 55) && canon.width && canon.height) {
        w = canon.width;
        h = canon.height;
      } else if (typeId === 22 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if ((typeId === 23 || typeId === 78) && canon.grids) {
        h = canon.grids.h.length + 1;
        w = canon.grids.v[0].length + 1;
      } else if ((typeId === 24 || typeId === 30 || typeId === 31 || typeId === 32 || typeId === 33 || typeId === 34 || typeId === 35 || typeId === 40 || typeId === 41 || typeId === 57 || typeId === 42 || typeId === 46 || typeId === 47 || typeId === 68 || typeId === 69 || typeId === 70 || typeId === 77 || typeId === 79) && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 25 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 26 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if (typeId === 27 && canon.cells) {
        h = canon.cells.length;
        w = canon.cells[0].length;
      } else if ((typeId === 28 || typeId === 36 || typeId === 44 || typeId === 45 || typeId === 48 || typeId === 49 || typeId === 50 || typeId === 56 || typeId === 76) && canon.width && canon.height) {
        w = canon.width;
        h = canon.height;
      } else if ((typeId === 37 || typeId === 38 || typeId === 39 || typeId === 43) && canon.cols && canon.rows) {
        w = canon.cols;
        h = canon.rows;      } else if (typeId === 58 && canon.circles) {
        h = canon.circles.length;
        w = canon.circles[0].length;
      } else if (typeId === 59 && canon.dots) {
        // Dot Plate: one more grid point than cells each way.
        h = canon.dots.length - 1;
        w = canon.dots[0].length - 1;
      }
      const res = await createPuzzle({
        puzzleType: typeId,
        difficulty: Number(difficulty),
        canonRepr: canon,
        title: title.trim() || undefined,
        author: author.trim() || undefined,
        width: w,
        height: h,
        ...(srcCollection ? { srcCollection: Number(srcCollection) } : {}),
        special,
        ...(allowUnverified ? { allowUnverified: true } : {}),
      });
      setSuccess(
        allowUnverified
          ? `Puzzle created unverified (id: ${res.id}) — listed under flagged puzzles`
          : `Puzzle created (id: ${res.id})`
      );
      setTitle("");
      setAuthor("");
      setCanonRepr("");
      setNonogramCheck(null);
      setImagePreview(null);
      setSpecial(false);
      setErrors({});
    } catch (err: unknown) {
      setErrors({ form: err instanceof Error ? err.message : "Failed to create" });
      setGateTimedOut(isGateTimeout(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!puzzleType) {
      setParseError("Select a puzzle type before uploading an image.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setImagePreview(dataUrl);
      setParseError(null);
      setRelayNotice(null);
      setParsing(true);

      try {
        const base64 = extractBase64(dataUrl);
        const scale = collections.find((c) => String(c.id) === srcCollection)?.effectiveDifficultyScale;
        const res = await parseImage(base64, Number(puzzleType), scale);
        const parsedJson = JSON.stringify(res.canon, null, 2);
        setCanonRepr(parsedJson);
        setRelayNotice(relayLabelNotice(res.relayLabels));
        checkSeq.current++;
        setNonogramCheck(null);
        if (Number(puzzleType) === NONOGRAM_TYPE) void runNonogramCheck(parsedJson);
        // Pre-fill from the scan, but never overwrite what the admin typed.
        setTitle((t) => t || res.metadata?.title || "");
        setAuthor((a) => a || res.metadata?.author || "");
        const parsedDifficulty = res.metadata?.difficulty;
        if (parsedDifficulty) setDifficulty((d) => d || String(parsedDifficulty));
        setParseError(null);
      } catch (err: unknown) {
        setParseError(err instanceof Error ? err.message : "Parse failed");
      } finally {
        setParsing(false);
      }
    };
    reader.readAsDataURL(file);
  }

  const showPreview = canonRepr.trim() && puzzleType;

  return (
    <div style={cardStyle}>
      <h2>New Question</h2>
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div style={fieldStyle}>
          <label>Puzzle type *</label>
          <select style={inputStyle} value={puzzleType} onChange={(e) => setPuzzleType(e.target.value)}>
            <option value="">— Select —</option>
            {sortPuzzleTypes(puzzleTypes).map((pt) => (
              <option key={pt.id} value={pt.id}>{pt.jpLabel}</option>
            ))}
          </select>
          {errors.puzzleType && <span style={errorStyle}>{errors.puzzleType}</span>}
        </div>
        <div style={fieldStyle}>
          <label>Difficulty *</label>
          <select style={inputStyle} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
            <option value="">— Select —</option>
            {DIFFICULTY_OPTIONS.map((d) => (
              <option key={d.value} value={d.value}>{d.label}</option>
            ))}
          </select>
          {errors.difficulty && <span style={errorStyle}>{errors.difficulty}</span>}
        </div>
        <div style={fieldStyle}>
          <label>Title</label>
          <input style={inputStyle} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div style={fieldStyle}>
          <label>Author</label>
          <input style={inputStyle} value={author} onChange={(e) => setAuthor(e.target.value)} />
        </div>
        <div style={fieldStyle}>
          <label>Source collection</label>
          <select style={inputStyle} value={srcCollection} onChange={(e) => setSrcCollection(e.target.value)}>
            <option value="">— None —</option>
            {collections.map((c) => (
              <option key={c.id} value={c.id}>{c.name}{c.sealed ? " (sealed)" : ""}</option>
            ))}
          </select>
        </div>
        <div style={fieldStyle}>
          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <input type="checkbox" checked={special} onChange={(e) => setSpecial(e.target.checked)} />
            Special
          </label>
        </div>

        <div style={{ border: "1px dashed #aaa", borderRadius: 8, padding: "1rem", background: "#fafafa" }}>
          <label style={{ fontWeight: "bold", marginBottom: "0.5rem", display: "block" }}>
            Parse from image (optional)
          </label>
          <p style={{ fontSize: "0.8rem", color: "#666", margin: "0 0 0.5rem" }}>
            Upload a puzzle image to auto-extract the canon JSON. Select puzzle type first.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            disabled={parsing}
          />
          {parsing && (
            <div style={{ marginTop: "0.5rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ display: "inline-block", width: 16, height: 16, border: "2px solid #333", borderTopColor: "transparent", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              <span style={{ fontSize: "0.85rem" }}>Parsing image (first call may take ~30s for cold start)...</span>
            </div>
          )}
          {parseError && <p style={{ ...errorStyle, marginTop: "0.5rem" }}>{parseError}</p>}
          {relayNotice && <p style={{ color: "#b26a00", fontSize: "0.85rem", marginTop: "0.5rem" }}>{relayNotice}</p>}
          {imagePreview && (
            <div style={{ marginTop: "0.5rem" }}>
              <img src={imagePreview} alt="Uploaded puzzle" style={{ maxWidth: 300, maxHeight: 300, border: "1px solid #ddd", borderRadius: 4 }} />
            </div>
          )}
        </div>

        <div style={fieldStyle}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <label>Canon repr (JSON) *</label>
            {hasEditor && !editorOpen && (
              <button
                type="button"
                onClick={() => setEditorOpen(true)}
                style={{ padding: "0.25rem 0.75rem", fontSize: "0.8rem", border: "1px solid #4a90d9", borderRadius: 4, background: "#f0f7ff", color: "#4a90d9", cursor: "pointer" }}
              >
                Open Board Editor
              </button>
            )}
            {puzzleType && !hasEditor && (
              <span style={{ fontSize: "0.75rem", color: "#999", fontStyle: "italic" }}>
                No visual editor supported for this puzzle type yet.
              </span>
            )}
          </div>
          {!hasEditor && (
            <textarea
              style={{ ...inputStyle, minHeight: 120, fontFamily: "monospace", fontSize: "0.8rem" }}
              value={canonRepr}
              onChange={(e) => setCanonRepr(e.target.value)}
            />
          )}
          {editorOpen && hasEditor && (
            <PuzzleEditorModal
              puzzleType={Number(puzzleType)}
              puzzleTypes={puzzleTypes}
              imageUrl={imagePreview ?? undefined}
              initialCanon={canonRepr}
              initialTitle={title}
              initialAuthor={author}
              initialDifficulty={Number(difficulty) || 3}
              initialSrcCollection={srcCollection ? Number(srcCollection) : null}
              collections={collections}
              onDone={(result) => {
                setCanonRepr(result.canonRepr);
                setTitle(result.title);
                setAuthor(result.author);
                setDifficulty(String(result.difficulty));
                setSrcCollection(result.srcCollection ? String(result.srcCollection) : "");
                setEditorOpen(false);
              }}
              onCancel={() => setEditorOpen(false)}
            />
          )}
          {errors.canonRepr && <span style={errorStyle}>{errors.canonRepr}</span>}
        </div>

        {showPreview && (
          <div style={{ border: "1px solid #ddd", borderRadius: 8, padding: "1rem" }}>
            <label style={{ fontWeight: "bold", marginBottom: "0.5rem", display: "block" }}>Preview</label>
            {Number(puzzleType) === NONOGRAM_TYPE && nonogramCheck && (
              <div style={{ marginBottom: "0.75rem" }}>
                <NonogramParseCheck
                  check={nonogramCheck}
                  canonRepr={canonRepr}
                  onCanonChange={setCanonRepr}
                  onCheckChange={setNonogramCheck}
                  onRecheck={(json) => void runNonogramCheck(json)}
                />
              </div>
            )}
            <CanonPreview
              puzzleType={Number(puzzleType)}
              canonRepr={canonRepr}
              nonogramMarks={Number(puzzleType) === NONOGRAM_TYPE ? checkMarks(nonogramCheck) : undefined}
            />
          </div>
        )}

        {errors.form && <span style={errorStyle}>{errors.form}</span>}
        {success && <span style={{ color: "green", fontSize: "0.85rem" }}>{success}</span>}
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button type="submit" disabled={submitting || parsing} style={{ padding: "0.5rem 1rem" }}>
            {submitting ? "Creating..." : "Create Question"}
          </button>
          {gateTimedOut && (
            <OverrideGateButton disabled={submitting || parsing} onClick={() => submit(true)} style={{ padding: "0.5rem 1rem" }} />
          )}
        </div>
      </form>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

function PuzzleEditRow({
  puzzle,
  puzzleTypes,
  collections,
  onSaved,
  onCancel,
}: {
  puzzle: Puzzle;
  puzzleTypes: PuzzleType[];
  collections?: Collection[];
  onSaved: (updated: Puzzle) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(puzzle.title || "");
  const [author, setAuthor] = useState(puzzle.author || "");
  const [difficulty, setDifficulty] = useState(String(puzzle.difficulty));
  const [srcCollection, setSrcCollection] = useState(puzzle.srcCollection ? String(puzzle.srcCollection) : "");
  const [special, setSpecial] = useState(!!puzzle.special);
  const [canonRepr, setCanonRepr] = useState(
    typeof puzzle.canonRepr === "string" ? puzzle.canonRepr : JSON.stringify(puzzle.canonRepr, null, 2)
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gateTimedOut, setGateTimedOut] = useState(false);
  // Shown only for an uncollected puzzle, so sealed collections are simply left out.
  const moveTargets = collections && creationTargets(collections);
  const showCollectionPicker = moveTargets && !puzzle.srcCollection;

  const typeName = puzzleTypes.find((pt) => pt.id === puzzle.puzzleType)?.name;
  const hasEditor = hasVisualEditor(typeName);

  async function handleConfirm(allowUnverified = false) {
    let parsedCanon: Record<string, unknown>;
    try {
      parsedCanon = JSON.parse(canonRepr);
    } catch {
      setError("Canon repr must be valid JSON");
      return;
    }

    setSaving(true);
    setError(null);
    setGateTimedOut(false);
    try {
      const updateData: Parameters<typeof updatePuzzle>[1] = {
        title: title.trim() || null,
        author: author.trim() || null,
        difficulty: Number(difficulty),
        canonRepr: parsedCanon,
        special,
        ...(allowUnverified ? { allowUnverified: true } : {}),
      };
      if (showCollectionPicker) {
        updateData.srcCollection = srcCollection ? Number(srcCollection) : null;
      }
      const res = await updatePuzzle(puzzle.id, updateData);
      onSaved(res.puzzle as unknown as Puzzle);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save");
      setGateTimedOut(isGateTimeout(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr>
      <td colSpan={6} style={{ padding: "0.75rem", background: "#fffbe6", borderBottom: "2px solid #e8c840" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            <div style={fieldStyle}>
              <label style={{ fontSize: "0.75rem", fontWeight: "bold" }}>Title</label>
              <input style={{ ...inputStyle, width: 200 }} value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div style={fieldStyle}>
              <label style={{ fontSize: "0.75rem", fontWeight: "bold" }}>Difficulty</label>
              <select style={{ ...inputStyle, width: 140 }} value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                {DIFFICULTY_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>{d.label}</option>
                ))}
              </select>
            </div>
            <div style={fieldStyle}>
              <label style={{ fontSize: "0.75rem", fontWeight: "bold" }}>Author</label>
              <input style={{ ...inputStyle, width: 160 }} value={author} onChange={(e) => setAuthor(e.target.value)} />
            </div>
            {showCollectionPicker && (
              <div style={fieldStyle}>
                <label style={{ fontSize: "0.75rem", fontWeight: "bold" }}>Collection</label>
                <select style={{ ...inputStyle, width: 200 }} value={srcCollection} onChange={(e) => setSrcCollection(e.target.value)}>
                  <option value="">— None —</option>
                  {moveTargets!.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}{c.sealed ? " (sealed)" : ""}</option>
                  ))}
                </select>
              </div>
            )}
            <div style={fieldStyle}>
              <label style={{ fontSize: "0.75rem", fontWeight: "bold", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <input type="checkbox" checked={special} onChange={(e) => setSpecial(e.target.checked)} />
                Special
              </label>
            </div>
          </div>
          <div style={fieldStyle}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <label style={{ fontSize: "0.75rem", fontWeight: "bold" }}>Canon repr (JSON)</label>
              {hasEditor && !editorOpen && (
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem", border: "1px solid #4a90d9", borderRadius: 4, background: "#f0f7ff", color: "#4a90d9", cursor: "pointer" }}
                >
                  Open Board Editor
                </button>
              )}
            </div>
            {!hasEditor && (
              <textarea
                style={{ ...inputStyle, minHeight: 100, fontFamily: "monospace", fontSize: "0.75rem" }}
                value={canonRepr}
                onChange={(e) => setCanonRepr(e.target.value)}
              />
            )}
            {editorOpen && hasEditor && (
              <PuzzleEditorModal
                puzzleType={puzzle.puzzleType}
                puzzleTypes={puzzleTypes}
                initialCanon={canonRepr}
                initialTitle={title}
                initialAuthor={author}
                initialDifficulty={Number(difficulty) || 3}
                initialSrcCollection={srcCollection ? Number(srcCollection) : null}
                collections={showCollectionPicker ? moveTargets : undefined}
                showCollection={showCollectionPicker}
                onDone={(result) => {
                  setCanonRepr(result.canonRepr);
                  setTitle(result.title);
                  setAuthor(result.author);
                  setDifficulty(String(result.difficulty));
                  if (showCollectionPicker) {
                    setSrcCollection(result.srcCollection ? String(result.srcCollection) : "");
                  }
                  setEditorOpen(false);
                }}
                onCancel={() => setEditorOpen(false)}
              />
            )}
          </div>
          {canonRepr.trim() && (
            <div style={{ border: "1px solid #ddd", borderRadius: 8, padding: "0.75rem", background: "#fff" }}>
              <label style={{ fontWeight: "bold", fontSize: "0.75rem", marginBottom: "0.25rem", display: "block" }}>Preview</label>
              <CanonPreview puzzleType={puzzle.puzzleType} canonRepr={canonRepr} />
            </div>
          )}
          {error && <span style={errorStyle}>{error}</span>}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              onClick={() => handleConfirm()}
              disabled={saving}
              style={{ padding: "0.3rem 0.75rem", fontSize: "0.8rem", background: "#4a90d9", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer" }}
            >
              {saving ? "Saving..." : "Confirm"}
            </button>
            {gateTimedOut && (
              <OverrideGateButton
                disabled={saving}
                onClick={() => handleConfirm(true)}
                style={{ padding: "0.3rem 0.75rem", fontSize: "0.8rem", borderRadius: 4 }}
              />
            )}
            <button
              onClick={onCancel}
              disabled={saving}
              style={{ padding: "0.3rem 0.75rem", fontSize: "0.8rem", border: "1px solid #ccc", borderRadius: 4, background: "#fff", cursor: "pointer" }}
            >
              Cancel
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}

type SortKey = "title" | "difficulty" | "author" | "size";
type SortDir = "asc" | "desc";

function comparePuzzles(a: Puzzle, b: Puzzle, key: SortKey, dir: SortDir): number {
  let cmp = 0;
  switch (key) {
    case "title":
      cmp = (a.title || "").toLowerCase().localeCompare((b.title || "").toLowerCase());
      break;
    case "difficulty":
      cmp = a.difficulty - b.difficulty;
      break;
    case "author":
      cmp = (a.author || "").localeCompare(b.author || "");
      break;
    case "size":
      cmp = sizeSortValue(a) - sizeSortValue(b);
      break;
  }
  return dir === "asc" ? cmp : -cmp;
}

function SortableHeader({ label, sortKey, currentKey, currentDir, onSort, style }: {
  label: string;
  sortKey: SortKey;
  currentKey: SortKey | null;
  currentDir: SortDir;
  onSort: (key: SortKey) => void;
  style?: React.CSSProperties;
}) {
  const indicator = currentKey === sortKey ? (currentDir === "asc" ? " ▲" : " ▼") : "";
  return (
    <th
      style={{ padding: "0.3rem", cursor: "pointer", userSelect: "none", ...style }}
      onClick={() => onSort(sortKey)}
    >
      {label}{indicator}
    </th>
  );
}

const NO_COLLECTION_ID = -1;

// Small coloured chip for a puzzle's auto-solve gate verdict (docs/auto-solve).
// Only the problem states are worth surfacing; "unique" and unclassified render nothing.
function ValidationBadge({ status }: { status?: Puzzle["validationStatus"] }) {
  if (status !== "multiple" && status !== "none" && status !== "unknown") return null;
  const label =
    status === "none"
      ? "No solution"
      : status === "multiple"
        ? "Multiple solutions"
        : "Unsolved (timed out)";
  return (
    <span
      title="Flagged by the registration gate — needs editorial review"
      style={{
        marginLeft: "0.4rem",
        padding: "0.05rem 0.4rem",
        fontSize: "0.7rem",
        fontWeight: 600,
        color: "#b71c1c",
        background: "#ffebee",
        border: "1px solid #ef9a9a",
        borderRadius: 3,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}

/**
 * Editorial review queue: the puzzles the registration gate could not uniquely solve
 * (validation_status IN 'multiple','none'). These are almost always mis-transcribed
 * clues; editors fix the canon inline and re-save, which re-runs the gate server-side.
 * Backfill flags only — nothing here is hidden or deleted automatically (D9).
 */
function ReviewQueue({
  puzzleTypes,
  collections,
}: {
  puzzleTypes: PuzzleType[];
  collections: Collection[];
}) {
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const puzzleTypeMap = Object.fromEntries(puzzleTypes.map((pt) => [pt.id, pt.jpLabel]));

  async function load() {
    setLoading(true);
    try {
      const res = await listPuzzles({ validation: "flagged" });
      setPuzzles(res.puzzles);
      setLoaded(true);
    } finally {
      setLoading(false);
    }
  }

  function handleToggle() {
    const next = !expanded;
    setExpanded(next);
    if (next && !loaded) load();
  }

  function handleSaved(updated: Puzzle) {
    // A successful re-save re-runs the gate. If it's now unique it drops out of the
    // flagged set; otherwise keep it with its new verdict. (In practice the edit endpoint
    // rejects a save that doesn't resolve to unique, so this mainly covers the drop case.)
    const s = updated.validationStatus;
    if (s === "multiple" || s === "none" || s === "unknown") {
      setPuzzles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } else {
      setPuzzles((prev) => prev.filter((p) => p.id !== updated.id));
    }
    setEditingId(null);
  }

  return (
    <div style={{ ...cardStyle, borderLeft: "4px solid #ef5350" }}>
      <div
        onClick={handleToggle}
        style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: "0.5rem" }}
      >
        <h2 style={{ margin: 0 }}>Editorial Review</h2>
        <span style={{ fontSize: "0.8rem", color: "#666" }}>
          {loaded ? `(${puzzles.length} flagged)` : "— puzzles the solver couldn't uniquely solve"}
        </span>
        <span style={{ marginLeft: "auto", fontSize: "0.9rem" }}>{expanded ? "▲" : "▼"}</span>
      </div>

      {expanded && (
        <div style={{ marginTop: "0.75rem" }}>
          {loading ? (
            <p style={{ margin: 0, fontSize: "0.85rem" }}>Loading…</p>
          ) : puzzles.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#2e7d32" }}>
              Nothing flagged — every solvable puzzle has a unique solution. 🎉
            </p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #ddd", textAlign: "left" }}>
                  <th style={{ padding: "0.3rem" }}>Type</th>
                  <th style={{ padding: "0.3rem" }}>Title</th>
                  <th style={{ padding: "0.3rem" }}>Collection</th>
                  <th style={{ padding: "0.3rem" }}>Verdict</th>
                  <th style={{ padding: "0.3rem", width: 50 }}></th>
                </tr>
              </thead>
              <tbody>
                {puzzles.map((p) => (
                  <>
                    <tr key={p.id} style={{ borderBottom: editingId === p.id ? "none" : "1px solid #f0f0f0" }}>
                      <td style={{ padding: "0.3rem" }}>{puzzleTypeMap[p.puzzleType] || `Type ${p.puzzleType}`}</td>
                      <td style={{ padding: "0.3rem" }}>{p.title || "(none)"}</td>
                      <td style={{ padding: "0.3rem" }}>{p.srcCollectionName || "—"}</td>
                      <td style={{ padding: "0.3rem" }}><ValidationBadge status={p.validationStatus} /></td>
                      <td style={{ padding: "0.3rem", textAlign: "center" }}>
                        <button
                          onClick={() => setEditingId(editingId === p.id ? null : p.id)}
                          style={{ padding: "0.15rem 0.4rem", fontSize: "0.75rem", border: "1px solid #4a90d9", borderRadius: 3, background: editingId === p.id ? "#4a90d9" : "#f0f7ff", color: editingId === p.id ? "#fff" : "#4a90d9", cursor: "pointer" }}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                    {editingId === p.id && (
                      <PuzzleEditRow
                        key={`${p.id}-edit`}
                        puzzle={p}
                        puzzleTypes={puzzleTypes}
                        collections={collections}
                        onSaved={handleSaved}
                        onCancel={() => setEditingId(null)}
                      />
                    )}
                  </>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

/** Requests in flight at once for a bulk action, as for title renames. */
const BULK_CONCURRENCY = 3;

/**
 * Actions on the questions checked in an open collection: set their difficulty, move
 * them to another collection (sealed ones take no new questions) or delete them.
 */
function BulkActionsBar({
  count,
  total,
  busy,
  message,
  moveTargets,
  canMoveToNone,
  onSelectAll,
  onDifficulty,
  onMove,
  onDelete,
}: {
  count: number;
  total: number;
  busy: string | null;
  message: { text: string; error: boolean } | null;
  moveTargets: Collection[];
  canMoveToNone: boolean;
  onSelectAll: () => void;
  onDifficulty: (difficulty: number) => void;
  onMove: (srcCollection: number | null) => void;
  onDelete: () => void;
}) {
  const [difficulty, setDifficulty] = useState("");
  // "" = nothing picked, "none" = uncollected, else a collection id.
  const [target, setTarget] = useState("");
  const disabled = count === 0 || busy !== null;
  const small = { padding: "0.3rem 0.6rem", fontSize: "0.8rem", border: "1px solid #ccc", borderRadius: 4 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", marginBottom: "0.5rem" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.5rem" }}>
        <button type="button" onClick={onSelectAll} disabled={busy !== null || total === 0} style={{ ...small, background: "#fff", cursor: "pointer" }}>
          {count === total && total > 0 ? "Clear selection" : "Select all"}
        </button>
        <span style={{ fontSize: "0.8rem", color: "#666", marginRight: "auto" }}>{count} selected</span>

        <select style={{ ...inputStyle, ...small, width: 130 }} value={difficulty} onChange={(e) => setDifficulty(e.target.value)} disabled={busy !== null}>
          <option value="">Difficulty…</option>
          {DIFFICULTY_OPTIONS.map((d) => (
            <option key={d.value} value={d.value}>{d.label}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onDifficulty(Number(difficulty))}
          disabled={disabled || !difficulty}
          style={{ ...small, background: "#f0f7ff", cursor: disabled || !difficulty ? "default" : "pointer" }}
        >
          Set
        </button>

        <select style={{ ...inputStyle, ...small, width: 180 }} value={target} onChange={(e) => setTarget(e.target.value)} disabled={busy !== null}>
          <option value="">Move to…</option>
          {canMoveToNone && <option value="none">— No collection —</option>}
          {moveTargets.map((c) => (
            <option key={c.id} value={c.id}>{c.name}{c.sealed ? " (sealed)" : ""}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onMove(target === "none" ? null : Number(target))}
          disabled={disabled || !target}
          style={{ ...small, background: "#f0f7ff", cursor: disabled || !target ? "default" : "pointer" }}
        >
          Move
        </button>

        <button
          type="button"
          onClick={onDelete}
          disabled={disabled}
          style={{ ...small, color: count > 0 ? "#fff" : undefined, background: count > 0 ? "#d33" : undefined, cursor: disabled ? "default" : "pointer" }}
        >
          {busy === "Deleting" ? "Deleting..." : `Delete (${count})`}
        </button>
      </div>
      {busy && busy !== "Deleting" && <span style={{ fontSize: "0.8rem", color: "#666" }}>{busy} {count} question(s)...</span>}
      {message && <span style={{ fontSize: "0.8rem", color: message.error ? "#d33" : "#2a7" }}>{message.text}</span>}
    </div>
  );
}

function CollectionBrowser({
  collections,
  puzzleTypes,
  onDataChanged,
}: {
  collections: Collection[];
  puzzleTypes: PuzzleType[];
  onDataChanged: () => void;
}) {

  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [loadingPuzzles, setLoadingPuzzles] = useState(false);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  // The bulk action in flight ("Deleting", "Updating", "Moving"), and the last one's outcome.
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);
  const [bulkMessage, setBulkMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Title A→Z by default, like the player's collection view.
  const [sortKey, setSortKey] = useState<SortKey>("title");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const puzzleTypeMap = Object.fromEntries(puzzleTypes.map((pt) => [pt.id, pt.jpLabel]));

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function sortItems(items: Puzzle[]): Puzzle[] {
    return [...items].sort((a, b) => comparePuzzles(a, b, sortKey, sortDir));
  }

  async function handleExpand(collectionId: number) {
    if (expandedId === collectionId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(collectionId);
    setChecked(new Set());
    setBulkMessage(null);
    setEditingId(null);
    setSortKey("title");
    setSortDir("asc");
    setLoadingPuzzles(true);
    try {
      const res = await listPuzzles({
        srcCollection: collectionId === NO_COLLECTION_ID ? "none" : collectionId,
      });
      setPuzzles(res.puzzles);
    } finally {
      setLoadingPuzzles(false);
    }
  }

  function toggleCheck(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleGroup(items: Puzzle[]) {
    setChecked((prev) => {
      const next = new Set(prev);
      const all = items.every((p) => next.has(p.id));
      for (const p of items) {
        if (all) next.delete(p.id);
        else next.add(p.id);
      }
      return next;
    });
  }

  /**
   * Run one request per checked question, a few at a time with retries (all at once
   * overruns the account's Lambda concurrency cap). Questions that failed stay checked,
   * so the same action can simply be run again.
   */
  async function runBulk(busyLabel: string, doneLabel: string, task: (id: string) => Promise<void>) {
    const ids = [...checked];
    if (ids.length === 0) return;
    setBulkBusy(busyLabel);
    setBulkMessage(null);
    const results = await runLimited(ids, BULK_CONCURRENCY, (id) => withRetry(() => task(id)));
    const failed = ids.filter((_, i) => results[i].status === "rejected");
    const firstError = results.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
    setChecked(new Set(failed));
    setBulkMessage(
      failed.length
        ? {
            text: `${failed.length} of ${ids.length} failed (left selected)${firstError instanceof Error ? `: ${firstError.message}` : ""}`,
            error: true,
          }
        : { text: `${doneLabel} ${ids.length} question(s)`, error: false },
    );
    setBulkBusy(null);
    onDataChanged();
  }

  /** Show a question's new row, or drop it from the list if it left this collection. */
  function applyUpdated(updated: Puzzle) {
    if ((updated.srcCollection ?? NO_COLLECTION_ID) !== expandedId) {
      setPuzzles((prev) => prev.filter((p) => p.id !== updated.id));
    } else {
      setPuzzles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    }
  }

  async function handleDelete() {
    if (checked.size === 0) return;
    const confirmed = window.confirm(`Delete ${checked.size} selected question(s)? This cannot be undone.`);
    if (!confirmed) return;
    await runBulk("Deleting", "Deleted", async (id) => {
      await deletePuzzle(id);
      setPuzzles((prev) => prev.filter((p) => p.id !== id));
    });
  }

  async function handleBulkDifficulty(difficulty: number) {
    await runBulk("Updating", "Updated", async (id) => {
      const res = await updatePuzzle(id, { difficulty });
      applyUpdated(res.puzzle as unknown as Puzzle);
    });
  }

  async function handleBulkMove(srcCollection: number | null) {
    await runBulk("Moving", "Moved", async (id) => {
      const res = await updatePuzzle(id, { srcCollection });
      applyUpdated(res.puzzle as unknown as Puzzle);
    });
  }

  const bulkBar = (
    <BulkActionsBar
      count={checked.size}
      total={puzzles.length}
      busy={bulkBusy}
      message={bulkMessage}
      moveTargets={creationTargets(collections).filter((c) => c.id !== expandedId)}
      canMoveToNone={expandedId !== NO_COLLECTION_ID}
      onSelectAll={() => setChecked(checked.size === puzzles.length ? new Set() : new Set(puzzles.map((p) => p.id)))}
      onDifficulty={handleBulkDifficulty}
      onMove={handleBulkMove}
      onDelete={handleDelete}
    />
  );

  function handleSaved(updated: Puzzle) {
    if (expandedId === NO_COLLECTION_ID && updated.srcCollection) {
      setPuzzles((prev) => prev.filter((p) => p.id !== updated.id));
    } else {
      setPuzzles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    }
    setEditingId(null);
    onDataChanged();
  }

  const groupedByType = puzzles.reduce<Record<number, Puzzle[]>>((acc, p) => {
    (acc[p.puzzleType] ??= []).push(p);
    return acc;
  }, {});

  return (
    <div style={cardStyle}>
      <h2>Collections</h2>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
        <thead>
          <tr style={{ borderBottom: "2px solid #ddd", textAlign: "left" }}>
            <th style={{ padding: "0.5rem" }}>Name</th>
            <th style={{ padding: "0.5rem" }}>Publisher</th>
            <th style={{ padding: "0.5rem" }}>Publish Date</th>
          </tr>
        </thead>
        <tbody>
          <tr
            onClick={() => handleExpand(NO_COLLECTION_ID)}
            style={{ cursor: "pointer", borderBottom: "1px solid #eee", background: expandedId === NO_COLLECTION_ID ? "#f0f7ff" : undefined }}
          >
            <td style={{ padding: "0.5rem", fontStyle: "italic", color: "#666" }}>(No Collection)</td>
            <td style={{ padding: "0.5rem" }}>—</td>
            <td style={{ padding: "0.5rem" }}>—</td>
          </tr>
          {expandedId === NO_COLLECTION_ID && (
            <tr>
              <td colSpan={3} style={{ padding: "0.75rem 0.5rem", background: "#fafafa" }}>
                {loadingPuzzles ? (
                  <p style={{ margin: 0, fontSize: "0.85rem" }}>Loading questions...</p>
                ) : puzzles.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "0.85rem", color: "#666" }}>No unassigned questions.</p>
                ) : (
                  <div>
                    {bulkBar}
                    {Object.entries(groupedByType).map(([typeId, items]) => (
                      <div key={typeId} style={{ marginBottom: "0.75rem" }}>
                        <div style={{ fontWeight: "bold", fontSize: "0.85rem", padding: "0.3rem 0.5rem", background: "#e8e8e8", borderRadius: 4, marginBottom: "0.25rem" }}>
                          {puzzleTypeMap[Number(typeId)] || `Type ${typeId}`} ({items.length})
                        </div>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                          <thead>
                            <tr style={{ borderBottom: "1px solid #ddd", textAlign: "left" }}>
                              <th style={{ padding: "0.3rem", width: 30, textAlign: "center" }}>
                                <input
                                  type="checkbox"
                                  title="Select all of this type"
                                  checked={items.every((p) => checked.has(p.id))}
                                  onChange={() => toggleGroup(items)}
                                />
                              </th>
                              <SortableHeader label="Title" sortKey="title" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                              <SortableHeader label="Difficulty" sortKey="difficulty" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                              <SortableHeader label="Author" sortKey="author" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                              <SortableHeader label="Size" sortKey="size" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                              <th style={{ padding: "0.3rem", width: 50 }}></th>
                            </tr>
                          </thead>
                          <tbody>
                            {sortItems(items).map((p) => (
                              <>
                                <tr key={p.id} style={{ borderBottom: editingId === p.id ? "none" : "1px solid #f0f0f0" }}>
                                  <td style={{ padding: "0.3rem", textAlign: "center" }}>
                                    <input
                                      type="checkbox"
                                      checked={checked.has(p.id)}
                                      onChange={() => toggleCheck(p.id)}
                                    />
                                  </td>
                                  <td style={{ padding: "0.3rem" }}>{p.title || "(none)"}<ValidationBadge status={p.validationStatus} /></td>
                                  <td style={{ padding: "0.3rem" }}>{DIFFICULTY_LABELS[p.difficulty] || String(p.difficulty)}</td>
                                  <td style={{ padding: "0.3rem" }}>{p.author || "N/A"}</td>
                                  <td style={{ padding: "0.3rem" }}>{sizeLabel(p)}</td>
                                  <td style={{ padding: "0.3rem", textAlign: "center" }}>
                                    <button
                                      onClick={() => setEditingId(editingId === p.id ? null : p.id)}
                                      style={{ padding: "0.15rem 0.4rem", fontSize: "0.75rem", border: "1px solid #4a90d9", borderRadius: 3, background: editingId === p.id ? "#4a90d9" : "#f0f7ff", color: editingId === p.id ? "#fff" : "#4a90d9", cursor: "pointer" }}
                                    >
                                      Edit
                                    </button>
                                  </td>
                                </tr>
                                {editingId === p.id && (
                                  <PuzzleEditRow
                                    key={`${p.id}-edit`}
                                    puzzle={p}
                                    puzzleTypes={puzzleTypes}
                                    collections={collections}
                                    onSaved={handleSaved}
                                    onCancel={() => setEditingId(null)}
                                  />
                                )}
                              </>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                )}
              </td>
            </tr>
          )}
          {collections.map((c) => (
            <>
              <tr
                key={c.id}
                onClick={() => handleExpand(c.id)}
                style={{ cursor: "pointer", borderBottom: "1px solid #eee", background: expandedId === c.id ? "#f0f7ff" : undefined }}
              >
                <td style={{ padding: "0.5rem" }}>{c.name}{c.sealed && <SealedTag />}</td>
                <td style={{ padding: "0.5rem" }}>{c.publisher || "—"}</td>
                <td style={{ padding: "0.5rem" }}>{c.publishAt || "—"}</td>
              </tr>
              {expandedId === c.id && (
                <tr key={`${c.id}-detail`}>
                  <td colSpan={3} style={{ padding: "0.75rem 0.5rem", background: "#fafafa" }}>
                    {loadingPuzzles ? (
                      <p style={{ margin: 0, fontSize: "0.85rem" }}>Loading questions...</p>
                    ) : puzzles.length === 0 ? (
                      <p style={{ margin: 0, fontSize: "0.85rem", color: "#666" }}>No questions in this collection.</p>
                    ) : (
                      <div>
                        {bulkBar}
                        {Object.entries(groupedByType).map(([typeId, items]) => (
                          <div key={typeId} style={{ marginBottom: "0.75rem" }}>
                            <div style={{ fontWeight: "bold", fontSize: "0.85rem", padding: "0.3rem 0.5rem", background: "#e8e8e8", borderRadius: 4, marginBottom: "0.25rem" }}>
                              {puzzleTypeMap[Number(typeId)] || `Type ${typeId}`} ({items.length})
                            </div>
                            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                              <thead>
                                <tr style={{ borderBottom: "1px solid #ddd", textAlign: "left" }}>
                                  <th style={{ padding: "0.3rem", width: 30, textAlign: "center" }}>
                                    <input
                                      type="checkbox"
                                      title="Select all of this type"
                                      checked={items.every((p) => checked.has(p.id))}
                                      onChange={() => toggleGroup(items)}
                                    />
                                  </th>
                                  <SortableHeader label="Title" sortKey="title" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                                  <SortableHeader label="Difficulty" sortKey="difficulty" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                                  <SortableHeader label="Author" sortKey="author" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                                  <SortableHeader label="Size" sortKey="size" currentKey={sortKey} currentDir={sortDir} onSort={handleSort} />
                                  <th style={{ padding: "0.3rem", width: 50 }}></th>
                                </tr>
                              </thead>
                              <tbody>
                                {sortItems(items).map((p) => (
                                  <>
                                    <tr key={p.id} style={{ borderBottom: editingId === p.id ? "none" : "1px solid #f0f0f0" }}>
                                      <td style={{ padding: "0.3rem", textAlign: "center" }}>
                                        <input
                                          type="checkbox"
                                          checked={checked.has(p.id)}
                                          onChange={() => toggleCheck(p.id)}
                                        />
                                      </td>
                                      <td style={{ padding: "0.3rem" }}>{p.title || "(none)"}<ValidationBadge status={p.validationStatus} /></td>
                                      <td style={{ padding: "0.3rem" }}>{DIFFICULTY_LABELS[p.difficulty] || String(p.difficulty)}</td>
                                      <td style={{ padding: "0.3rem" }}>{p.author || "N/A"}</td>
                                      <td style={{ padding: "0.3rem" }}>{sizeLabel(p)}</td>
                                      <td style={{ padding: "0.3rem", textAlign: "center" }}>
                                        <button
                                          onClick={() => setEditingId(editingId === p.id ? null : p.id)}
                                          style={{ padding: "0.15rem 0.4rem", fontSize: "0.75rem", border: "1px solid #4a90d9", borderRadius: 3, background: editingId === p.id ? "#4a90d9" : "#f0f7ff", color: editingId === p.id ? "#fff" : "#4a90d9", cursor: "pointer" }}
                                        >
                                          Edit
                                        </button>
                                      </td>
                                    </tr>
                                    {editingId === p.id && (
                                      <PuzzleEditRow
                                        key={`${p.id}-edit`}
                                        puzzle={p}
                                        puzzleTypes={puzzleTypes}
                                        onSaved={handleSaved}
                                        onCancel={() => setEditingId(null)}
                                      />
                                    )}
                                  </>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Admin() {
  const [puzzleTypes, setPuzzleTypes] = useState<PuzzleType[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [publishers, setPublishers] = useState<Publisher[]>([]);
  const [loading, setLoading] = useState(true);

  function loadData() {
    // Publishers load on their own so a missing /publishers route can't block the page.
    listPublishers().then((r) => setPublishers(r.publishers)).catch(() => {});
    Promise.all([listPuzzleTypes(), listCollections()])
      .then(([ptRes, cRes]) => {
        setPuzzleTypes(ptRes.puzzleTypes);
        setCollections(sortCollections(cRes.collections));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadData(); }, []);

  if (loading) return <p>Loading...</p>;

  // Sealed collections take no new puzzles, so the create forms never offer them.
  const targets = creationTargets(collections);

  return (
    <div>
      <h1>Admin</h1>
      <p>
        <Link to="/admin/dashboard">Dashboard →</Link>{" "}
        <span style={{ color: "#666" }}>question, type and collection counts</span>
      </p>
      <p>
        <Link to="/admin/nonogram-strips">Big nonogram from clue strips →</Link>{" "}
        <span style={{ color: "#666" }}>for a board too big for one photo</span>
      </p>
      <p>
        <Link to="/admin/relay">Question relay →</Link>{" "}
        <span style={{ color: "#666" }}>consecutive sudoku questions linked by labelled cells</span>
      </p>
      <ReviewQueue puzzleTypes={puzzleTypes} collections={collections} />
      <CollectionBrowser collections={collections} puzzleTypes={puzzleTypes} onDataChanged={loadData} />
      <PublisherManager publishers={publishers} onChanged={loadData} />
      <CollectionForm publishers={publishers} onCreated={loadData} />
      <EditCollectionForm collections={collections} publishers={publishers} puzzleTypes={puzzleTypes} onSaved={loadData} />
      <BatchUploadForm puzzleTypes={puzzleTypes} collections={targets} />
      <QuestionForm puzzleTypes={puzzleTypes} collections={targets} />
    </div>
  );
}
