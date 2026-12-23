import { ColorNonogramAnswer, ColorNonogramCanon, ColorNonogramRun } from "../types/canon";

/**
 * Pure rules, painting and authoring helpers for Color Nonogram (type 71). The Android
 * engine and authoring (ColorNonogramEngine.kt, ColorNonogramAuthoring.kt) port them.
 */

export interface Ink {
  name: string;
  /** Cell color. Never one of the neutrals in cosmetics.ts: a theme must not recolor it. */
  hex: string;
  /** Digits on that color. */
  text: string;
  /** The letter the editor's clue text uses. */
  letter: string;
}

/** Every color a palette can hold, in palette order (schemas/canon/color-nonogram.json). */
export const COLOR_INKS: Ink[] = [
  { name: "black", hex: "#2e2e2e", text: "#fefefe", letter: "k" },
  { name: "red", hex: "#d9363e", text: "#fefefe", letter: "r" },
  { name: "orange", hex: "#f28c38", text: "#1c1c1c", letter: "o" },
  { name: "yellow", hex: "#f7d32e", text: "#1c1c1c", letter: "y" },
  { name: "green", hex: "#3a9a55", text: "#fefefe", letter: "g" },
  { name: "blue", hex: "#2f6fd0", text: "#fefefe", letter: "b" },
  { name: "purple", hex: "#8449a8", text: "#fefefe", letter: "p" },
  { name: "pink", hex: "#f49ac1", text: "#1c1c1c", letter: "i" },
  { name: "brown", hex: "#8a5a35", text: "#fefefe", letter: "n" },
  { name: "gray", hex: "#a3a3a3", text: "#1c1c1c", letter: "a" },
];

export const MAX_COLORS = 8;

const UNKNOWN_INK: Ink = { name: "?", hex: "#ff00ff", text: "#fefefe", letter: "?" };

/** The ink of palette number `color` (1-based). */
export function inkOf(palette: string[], color: number): Ink {
  return COLOR_INKS.find((ink) => ink.name === palette[color - 1]) ?? UNKNOWN_INK;
}

// --- marks -------------------------------------------------------------------

export const UNSET = 0;
/** A cell the player marked as empty. Colors are 1..n. */
export const CROSSED = -1;

export function parseColorNonogramCanon(repr: unknown): ColorNonogramCanon {
  return (typeof repr === "string" ? JSON.parse(repr) : repr) as ColorNonogramCanon;
}

/** "col,row" -> mark as a full grid; anything that isn't a mark of this board is unset. */
export function colorNonogramAnswer(canon: ColorNonogramCanon, values: Record<string, number>): ColorNonogramAnswer {
  return {
    cells: canon.rowClues.map((_, r) =>
      canon.colClues.map((_, c) => {
        const v = values[`${c},${r}`];
        return v === CROSSED || (Number.isInteger(v) && v >= 1 && v <= canon.palette.length) ? v : UNSET;
      })
    ),
  };
}

export function colorNonogramValues(answer: ColorNonogramAnswer | null | undefined): Record<string, number> {
  const values: Record<string, number> = {};
  answer?.cells?.forEach((row, r) => row.forEach((v, c) => {
    if (v !== UNSET) values[`${c},${r}`] = v;
  }));
  return values;
}

/** Share of the board's cells painted or crossed, 0..100. */
export function colorNonogramProgress(canon: ColorNonogramCanon, values: Record<string, number>): number {
  const cells = colorNonogramAnswer(canon, values).cells.flat();
  return cells.length ? (cells.filter((v) => v !== UNSET).length / cells.length) * 100 : 0;
}

/** The runs painted in a line of marks. */
export function runsOf(line: number[]): ColorNonogramRun[] {
  const runs: ColorNonogramRun[] = [];
  line.forEach((v, i) => {
    if (v < 1) return;
    if (i > 0 && line[i - 1] === v) runs[runs.length - 1].count++;
    else runs.push({ count: 1, color: v });
  });
  return runs;
}

/** Every line's painted runs are exactly its clue. Unset cells count as empty. */
export function isColorNonogramSolved(canon: ColorNonogramCanon, cells: number[][]): boolean {
  const matches = (line: number[], clue: ColorNonogramRun[]) => {
    const runs = runsOf(line);
    return runs.length === clue.length && runs.every((r, i) => r.count === clue[i].count && r.color === clue[i].color);
  };
  return (
    canon.rowClues.every((clue, r) => matches(cells[r], clue)) &&
    canon.colClues.every((clue, c) => matches(cells.map((row) => row[c]), clue))
  );
}

// --- painting ----------------------------------------------------------------

/** What one drag does: cells holding `from` (null = any mark) become `to`. */
export interface Stroke {
  from: number | null;
  to: number;
}

/**
 * The stroke a drag with `tool` (a color, CROSSED, or UNSET for the eraser) makes when it
 * starts on a cell holding `mark`. Painting fills unset cells only, so it never overwrites
 * an answered cell; starting on the tool's own mark clears that mark, and only that one.
 */
export function strokeFor(tool: number, mark: number): Stroke {
  if (tool === UNSET) return { from: null, to: UNSET };
  return mark === tool ? { from: tool, to: UNSET } : { from: UNSET, to: tool };
}

export function applyStroke(stroke: Stroke, mark: number): number {
  return stroke.from === null || stroke.from === mark ? stroke.to : mark;
}

// --- authoring ---------------------------------------------------------------

/** Cells a clue needs: its runs, plus a gap between neighbours of one color. */
export function minLength(clue: ColorNonogramRun[]): number {
  return clue.reduce((n, run, i) => n + run.count + (i > 0 && clue[i - 1].color === run.color ? 1 : 0), 0);
}

/** Painted cells per palette color over some lines. */
export function colorTotals(lines: ColorNonogramRun[][], colors: number): number[] {
  const totals = Array<number>(colors).fill(0);
  for (const run of lines.flat()) if (run.color >= 1 && run.color <= colors) totals[run.color - 1] += run.count;
  return totals;
}

/** Problems that keep a board from being saved; the API's semanticChecks[71] rejects the same. */
export function colorNonogramFormatProblems(canon: ColorNonogramCanon): string[] {
  const { palette, rowClues, colClues } = canon;
  const problems: string[] = [];
  if (!palette.length) problems.push("The palette has no colors.");
  if (palette.length > MAX_COLORS) problems.push(`The palette has more than ${MAX_COLORS} colors.`);
  if (new Set(palette).size !== palette.length) problems.push("The palette lists a color twice.");
  for (const name of palette) {
    if (!COLOR_INKS.some((ink) => ink.name === name)) problems.push(`"${name}" isn't a palette color.`);
  }
  if (!rowClues.length || !colClues.length) problems.push("The board has no rows or no columns.");
  const line = (clue: ColorNonogramRun[], label: string, length: number) => {
    if (clue.some((run) => !Number.isInteger(run.count) || run.count < 1)) problems.push(`${label} has a run shorter than 1.`);
    if (clue.some((run) => !Number.isInteger(run.color) || run.color < 1 || run.color > palette.length)) {
      problems.push(`${label} uses a color that isn't in the palette.`);
    }
    const need = minLength(clue);
    if (need > length) problems.push(`${label} needs ${need} cells but has ${length}.`);
  };
  rowClues.forEach((clue, r) => line(clue, `Row ${r + 1}`, colClues.length));
  colClues.forEach((clue, c) => line(clue, `Column ${c + 1}`, rowClues.length));
  const inRows = colorTotals(rowClues, palette.length);
  const inCols = colorTotals(colClues, palette.length);
  palette.forEach((name, i) => {
    if (inRows[i] !== inCols[i]) problems.push(`The rows have ${inRows[i]} ${name} cells but the columns have ${inCols[i]}.`);
  });
  return problems;
}

/** Likely slips that don't block saving. */
export function colorNonogramWarnings(canon: ColorNonogramCanon): string[] {
  if ([...canon.rowClues, ...canon.colClues].every((clue) => !clue.length)) return ["No clues."];
  return canon.palette.filter((_, i) => !colorInUse(canon, i + 1)).map((name) => `No clue uses ${name}.`);
}

/** A clue as text: "3b 1k 8b". */
export function formatClue(clue: ColorNonogramRun[], palette: string[]): string {
  return clue.map((run) => `${run.count}${inkOf(palette, run.color).letter}`).join(" ");
}

/**
 * Read clue text ("3b 1k 8b", spaces or commas between runs) against `palette`, which grows
 * by any color it doesn't have yet. An empty text or "0" is a line with nothing to paint.
 * Null when the text isn't a clue, or needs a ninth color.
 */
export function parseClueText(text: string, palette: string[]): { clue: ColorNonogramRun[]; palette: string[] } | null {
  const compact = text.toLowerCase().replace(/(\d)\s+(?=[a-z])/g, "$1");
  const parts = compact.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 1 && parts[0] === "0") return { clue: [], palette };
  const next = [...palette];
  const clue: ColorNonogramRun[] = [];
  for (const part of parts) {
    const m = /^(\d{1,3})([a-z])$/.exec(part);
    const ink = m && COLOR_INKS.find((i) => i.letter === m[2]);
    if (!m || !ink || Number(m[1]) < 1) return null;
    if (!next.includes(ink.name)) next.push(ink.name);
    clue.push({ count: Number(m[1]), color: next.indexOf(ink.name) + 1 });
  }
  return next.length > MAX_COLORS ? null : { clue, palette: next };
}

/** Is palette number `color` used by any clue? */
export function colorInUse(canon: ColorNonogramCanon, color: number): boolean {
  return [...canon.rowClues, ...canon.colClues].some((clue) => clue.some((run) => run.color === color));
}

/** Drop an unused color; later colors move up. A color in use is left alone. */
export function removeColor(canon: ColorNonogramCanon, color: number): ColorNonogramCanon {
  if (colorInUse(canon, color) || canon.palette.length <= 1) return canon;
  const shift = (lines: ColorNonogramRun[][]) =>
    lines.map((clue) => clue.map((run) => (run.color > color ? { ...run, color: run.color - 1 } : run)));
  return {
    palette: canon.palette.filter((_, i) => i !== color - 1),
    rowClues: shift(canon.rowClues),
    colClues: shift(canon.colClues),
  };
}

/**
 * Turn palette color `color` into `name`, for a parse that misnamed an ink. Two inks trade
 * names when `name` is already in the palette.
 */
export function renameColor(canon: ColorNonogramCanon, color: number, name: string): ColorNonogramCanon {
  const old = canon.palette[color - 1];
  return { ...canon, palette: canon.palette.map((n, i) => (i === color - 1 ? name : n === name ? old : n)) };
}
