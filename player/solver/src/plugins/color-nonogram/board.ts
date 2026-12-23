import { CellValues } from "../../types";
import { ColorNonogramCanon, ColorRun, LineResult, Spec, analyzeLine, buildSpec, isSettled } from "./model";

/** The client's mark for a crossed cell; a color is its palette number, 0 is unset. */
export const CLIENT_CROSSED = -1;

/** A client mark as a cell mask: a color, a cross (empty), or anything (`full`). */
export function maskOfMark(mark: number | undefined, full: number): number {
  if (mark === CLIENT_CROSSED) return 1;
  return mark && mark > 0 && (1 << mark) & full ? 1 << mark : full;
}

/** A solver value (0 = empty, c = color) as the client's mark. */
export const toClient = (value: number) => (value === 0 ? CLIENT_CROSSED : value);

/**
 * The hint board: the puzzle's lines plus the player's marks as cell masks. Cell ids are
 * `row * cols + col`; lines are rows, then columns (see {@link Spec}). Per-line results
 * are computed once, lazily, and shared by every technique.
 */
export class ColorNonogramBoard {
  private results: (LineResult | null)[] | null = null;

  private constructor(
    readonly spec: Spec,
    readonly palette: string[],
    readonly state: Uint16Array
  ) {}

  static build(canon: ColorNonogramCanon, values: CellValues): ColorNonogramBoard {
    const spec = buildSpec(canon);
    const state = Uint16Array.from({ length: spec.rows * spec.cols }, (_, id) =>
      maskOfMark(values[`${id % spec.cols},${Math.floor(id / spec.cols)}`], spec.full)
    );
    return new ColorNonogramBoard(spec, canon.palette, state);
  }

  get lineCount(): number {
    return this.spec.rows + this.spec.cols;
  }

  /** What line `l` allows given the player's marks: null = its marks can't fit its clue. */
  line(l: number): LineResult | null {
    this.results ??= this.spec.lineCells.map((ids, i) =>
      analyzeLine(
        ids.map((id) => this.state[id]),
        this.spec.runs[i]
      )
    );
    return this.results[l];
  }

  /** The cells line `l` settles on its own that the player hasn't marked yet, as masks. */
  deductions(l: number): { cell: number; mask: number }[] {
    const solved = this.line(l);
    if (!solved) return [];
    return this.spec.lineCells[l]
      .map((cell, i) => ({ cell, mask: solved.masks[i] }))
      .filter(({ cell, mask }) => !isSettled(this.state[cell]) && isSettled(mask));
  }

  unknownCount(l: number): number {
    return this.spec.lineCells[l].filter((id) => !isSettled(this.state[id])).length;
  }

  focusLine(l: number): { axis: "row" | "col"; index: number } {
    return l < this.spec.rows ? { axis: "row", index: l } : { axis: "col", index: l - this.spec.rows };
  }

  /** "Row 3 (clue 2 red, 1 black)", 1-based like the board's coordinate labels. */
  lineLabel(l: number): string {
    const { rows, runs } = this.spec;
    const clue = (run: ColorRun) => `${run.count} ${this.palette[run.color - 1]}`;
    return `${l < rows ? `Row ${l + 1}` : `Column ${l - rows + 1}`} (clue ${runs[l].map(clue).join(", ") || "none"})`;
  }

  /** "row 3, column 5", 1-based. */
  cellLabel(id: number): string {
    return `row ${Math.floor(id / this.spec.cols) + 1}, column ${(id % this.spec.cols) + 1}`;
  }

  /** "red" / "empty". */
  valueLabel(value: number): string {
    return value === 0 ? "empty" : this.palette[value - 1];
  }
}

export type RunStatus = "normal" | "satisfied" | "error";

/**
 * Per clue run, given a line's client marks: "error" (all runs) when no arrangement fits
 * them, "satisfied" when the run has one possible place left and all of it is painted.
 */
export function lineStatus(marks: number[], runs: ColorRun[], colors: number): RunStatus[] {
  const full = (1 << (colors + 1)) - 1;
  const solved = analyzeLine(
    marks.map((m) => maskOfMark(m, full)),
    runs
  );
  if (!solved) return runs.map(() => "error");
  return runs.map(({ count, color }, j) => {
    const { min, max } = solved.starts[j];
    return min === max && marks.slice(min, min + count).every((m) => m === color) ? "satisfied" : "normal";
  });
}
