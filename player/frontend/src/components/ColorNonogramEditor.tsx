import { useEffect, useMemo, useState } from "react";
import { ColorNonogramCanon, ColorNonogramRun } from "../types/canon";
import ColorNonogramBoard from "./ColorNonogramBoard";
import {
  COLOR_INKS, MAX_COLORS, colorInUse, colorNonogramFormatProblems, colorNonogramWarnings, colorTotals, formatClue, inkOf, parseClueText,
  removeColor, renameColor,
} from "./colorNonogramRules";

interface ColorNonogramEditorProps {
  initialJson: string;
  onChange: (json: string) => void;
}

function parseCanon(json: string): ColorNonogramCanon | null {
  try {
    const p = JSON.parse(json);
    const lines = (v: unknown) =>
      Array.isArray(v) && v.every((l) => Array.isArray(l) && l.every((run) => run && typeof run === "object"));
    if (!Array.isArray(p?.palette) || !lines(p.rowClues) || !lines(p.colClues)) return null;
    return { palette: p.palette, rowClues: p.rowClues, colClues: p.colClues };
  } catch {
    return null;
  }
}

/** A blank board: every line empty, black only. */
export function createEmptyColorNonogram(rows: number, cols: number): ColorNonogramCanon {
  const blank = (n: number): ColorNonogramRun[][] => Array.from({ length: n }, () => []);
  return { palette: ["black"], rowClues: blank(rows), colClues: blank(cols) };
}

/** One line's clue as text. Commits on blur or Enter; text that isn't a clue stays, marked. */
function ClueInput({ label, clue, palette, onCommit }: {
  label: string;
  clue: ColorNonogramRun[];
  palette: string[];
  onCommit: (clue: ColorNonogramRun[], palette: string[]) => void;
}) {
  const value = formatClue(clue, palette);
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const bad = parseClueText(text, palette) === null;
  const commit = () => {
    const next = parseClueText(text, palette);
    if (!next) return;
    setText(formatClue(next.clue, next.palette));
    onCommit(next.clue, next.palette);
  };
  return (
    <span>
      <input
        type="text"
        aria-label={label}
        aria-invalid={bad}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
        style={{ width: 300, fontFamily: "monospace", fontSize: "0.85rem", border: `1px solid ${bad ? "#d33" : "#999"}` }}
      />
      {bad && <span role="alert" style={{ display: "block", fontSize: "0.75rem", color: "#d33" }}>Not a clue, so not applied. Write it like 3b 1k.</span>}
    </span>
  );
}

export default function ColorNonogramEditor({ initialJson, onChange }: ColorNonogramEditorProps) {
  const [jsonText, setJsonText] = useState(initialJson);
  const [newRows, setNewRows] = useState(15);
  const [newCols, setNewCols] = useState(15);
  const canon = useMemo(() => parseCanon(jsonText), [jsonText]);

  useEffect(() => {
    onChange(jsonText);
  }, [jsonText, onChange]);

  const update = (next: ColorNonogramCanon) => setJsonText(JSON.stringify(next));

  if (!canon) {
    return (
      <div>
        <p style={{ color: "#c33", fontSize: "0.85rem" }}>This isn't a color nonogram yet. Start a blank board or fix the JSON.</p>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
          <label>Rows: <input type="number" min={1} value={newRows} onChange={(e) => setNewRows(Math.max(1, Number(e.target.value) || 1))} style={{ width: 50 }} /></label>
          <label>Cols: <input type="number" min={1} value={newCols} onChange={(e) => setNewCols(Math.max(1, Number(e.target.value) || 1))} style={{ width: 50 }} /></label>
          <button type="button" onClick={() => update(createEmptyColorNonogram(newRows, newCols))}>Blank board</button>
        </div>
        <textarea value={jsonText} onChange={(e) => setJsonText(e.target.value)} rows={10} style={{ width: "100%", fontFamily: "monospace" }} />
      </div>
    );
  }

  const { palette, rowClues, colClues } = canon;
  const problems = colorNonogramFormatProblems(canon);
  const warnings = colorNonogramWarnings(canon);
  const inRows = colorTotals(rowClues, palette.length);
  const inCols = colorTotals(colClues, palette.length);

  const setLine = (axis: "rowClues" | "colClues", i: number, clue: ColorNonogramRun[], nextPalette: string[]) =>
    update({ ...canon, palette: nextPalette, [axis]: canon[axis].map((old, j) => (j === i ? clue : old)) });

  const lineList = (axis: "rowClues" | "colClues", title: string, one: string) => (
    <div>
      <h4 style={{ margin: "0 0 0.5rem" }}>{title}</h4>
      <button type="button" onClick={() => update({ ...canon, [axis]: [[], ...canon[axis]] })} style={{ marginBottom: 4 }}>
        + {one} at the start
      </button>
      {canon[axis].map((clue, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 4 }}>
          <span style={{ width: 28, fontSize: "0.85rem", textAlign: "right" }}>{one[0]}{i + 1}</span>
          <ClueInput label={`${one} ${i + 1}`} clue={clue} palette={palette} onCommit={(next, p) => setLine(axis, i, next, p)} />
          <button
            type="button"
            title={`Delete ${one.toLowerCase()} ${i + 1}`}
            aria-label={`Delete ${one.toLowerCase()} ${i + 1}`}
            disabled={canon[axis].length <= 1}
            onClick={() => update({ ...canon, [axis]: canon[axis].filter((_, j) => j !== i) })}
          >
            ×
          </button>
        </div>
      ))}
      <button type="button" onClick={() => update({ ...canon, [axis]: [...canon[axis], []] })}>+ {one} at the end</button>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div>
        <h4 style={{ margin: "0 0 0.5rem" }}>Colors</h4>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {palette.map((name, i) => {
            const ink = inkOf(palette, i + 1);
            const used = colorInUse(canon, i + 1);
            const differ = inRows[i] !== inCols[i];
            return (
              <div key={name} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.85rem" }}>
                <span style={{ width: 24, height: 24, lineHeight: "24px", textAlign: "center", borderRadius: 3, fontWeight: "bold", background: ink.hex, color: ink.text }}>
                  {ink.letter}
                </span>
                <select
                  aria-label={`Color ${i + 1}`}
                  title="Rename this color everywhere; two colors in the palette trade names"
                  value={name}
                  onChange={(e) => update(renameColor(canon, i + 1, e.target.value))}
                >
                  {COLOR_INKS.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                </select>
                <span style={{ color: differ ? "#d33" : "#666" }}>
                  rows {inRows[i]}, columns {inCols[i]}{differ && " (must match)"}
                </span>
                <button
                  type="button"
                  disabled={used || palette.length <= 1}
                  title={used ? "A clue uses this color" : `Remove ${name}`}
                  onClick={() => update(removeColor(canon, i + 1))}
                >
                  Remove
                </button>
              </div>
            );
          })}
          {palette.length < MAX_COLORS && (
            <select
              aria-label="Add a color"
              value=""
              onChange={(e) => { if (e.target.value) update({ ...canon, palette: [...palette, e.target.value] }); }}
              style={{ width: 130 }}
            >
              <option value="">Add a color…</option>
              {COLOR_INKS.filter((c) => !palette.includes(c.name)).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {problems.length > 0 && (
        <div style={{ color: "#c33", fontSize: "0.8rem" }}>
          <strong>Fix before saving:</strong>
          <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.25rem" }}>
            {problems.map((p) => <li key={p}>{p}</li>)}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div style={{ color: "#a66b00", fontSize: "0.8rem" }}>
          <strong>Check:</strong> {warnings.join(" ")}
        </div>
      )}

      <ColorNonogramBoard key={jsonText} canon={canon} readonly />

      <p style={{ fontSize: "0.8rem", color: "#666", margin: 0 }}>
        Type a clue as length and color letter: <code>3b 1k 8b</code>. Leave it empty for a line with nothing to paint. Letters:{" "}
        {COLOR_INKS.map((c) => `${c.letter} ${c.name}`).join(", ")}. A color you type that isn't above is added.
      </p>
      <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap" }}>
        {lineList("rowClues", "Row clues", "Row")}
        {lineList("colClues", "Column clues", "Column")}
      </div>
    </div>
  );
}
