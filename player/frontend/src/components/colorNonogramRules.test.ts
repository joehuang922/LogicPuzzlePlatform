import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { ColorNonogramCanon } from "../types/canon";
import {
  COLOR_INKS, CROSSED, UNSET, applyStroke, colorNonogramAnswer, colorNonogramFormatProblems, colorNonogramProgress,
  colorNonogramWarnings,  colorNonogramValues, colorTotals, formatClue, isColorNonogramSolved, minLength, parseClueText, removeColor, renameColor,
  runsOf, strokeFor,
} from "./colorNonogramRules";

// 3x2: red red blue / blue . red
const CELLS = [[1, 1, 2], [2, 0, 1]];
const run = (count: number, color: number) => ({ count, color });
const canon: ColorNonogramCanon = {
  palette: ["red", "blue"],
  rowClues: [[run(2, 1), run(1, 2)], [run(1, 2), run(1, 1)]],
  colClues: [[run(1, 1), run(1, 2)], [run(1, 1)], [run(1, 2), run(1, 1)]],
};
const sample = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../docs/color-nonogram/board-color-nonogram-1.canon.json"), "utf8")
) as ColorNonogramCanon;

describe("answer", () => {
  it("different colors may touch, one color needs a gap", () => {
    expect(runsOf([1, 1, 2, 0, 2, 2, -1, 1])).toEqual([run(2, 1), run(1, 2), run(2, 2), run(1, 1)]);
    expect(minLength([run(2, 1), run(1, 2)])).toBe(3);
    expect(minLength([run(2, 1), run(1, 1)])).toBe(4);
  });

  it("is solved by the right colors only; crosses don't matter", () => {
    expect(isColorNonogramSolved(canon, CELLS)).toBe(true);
    expect(isColorNonogramSolved(canon, [[1, 1, 2], [2, CROSSED, 1]])).toBe(true);
    expect(isColorNonogramSolved(canon, [[1, 1, 2], [1, 0, 2]])).toBe(false);
    expect(isColorNonogramSolved(canon, [[1, 1, 2], [2, 0, 0]])).toBe(false);
  });

  it("round-trips marks and ignores ones that aren't", () => {
    const values = { "0,0": 1, "2,0": 2, "1,1": CROSSED };
    const answer = colorNonogramAnswer(canon, { ...values, "9,9": 1, "1,0": 7 });
    expect(answer.cells).toEqual([[1, 0, 2], [0, -1, 0]]);
    expect(colorNonogramValues(answer)).toEqual(values);
    expect(colorNonogramProgress(canon, values)).toBe(50);
  });
});

describe("painting", () => {
  const drag = (tool: number, line: number[]) => {
    const stroke = strokeFor(tool, line[0]);
    return line.map((m) => applyStroke(stroke, m));
  };
  it("fills unset cells and never overwrites an answered one", () => {
    expect(drag(1, [UNSET, 2, CROSSED, UNSET])).toEqual([1, 2, CROSSED, 1]);
    expect(drag(1, [2, UNSET, UNSET])).toEqual([2, 1, 1]);
    expect(drag(CROSSED, [UNSET, 1, UNSET])).toEqual([CROSSED, 1, CROSSED]);
  });
  it("starting on the tool's own mark clears only that mark", () => {
    expect(drag(1, [1, 1, 2, CROSSED, UNSET])).toEqual([0, 0, 2, CROSSED, 0]);
    expect(drag(CROSSED, [CROSSED, 1, CROSSED])).toEqual([0, 1, 0]);
  });
  it("the eraser clears anything", () => {
    expect(drag(UNSET, [1, 2, CROSSED, UNSET])).toEqual([0, 0, 0, 0]);
  });
});

describe("authoring", () => {
  it("the samples have no problems", () => {
    expect(colorNonogramFormatProblems(canon)).toEqual([]);
    expect(colorNonogramFormatProblems(sample)).toEqual([]);
    expect(colorTotals(sample.rowClues, 4)).toEqual(colorTotals(sample.colClues, 4));
  });

  it("lists overlong lines, unknown colors and totals that differ", () => {
    const bad = { ...canon, rowClues: [[run(2, 1), run(1, 1)], canon.rowClues[1]] };
    expect(colorNonogramFormatProblems(bad)).toEqual([
      "Row 1 needs 4 cells but has 3.",
      "The rows have 4 red cells but the columns have 3.",
      "The rows have 1 blue cells but the columns have 2.",
    ]);
    expect(colorNonogramFormatProblems({ ...canon, palette: ["red"] })).toContain("Row 1 uses a color that isn't in the palette.");
    expect(colorNonogramFormatProblems({ ...canon, palette: ["red", "red"] })).toContain("The palette lists a color twice.");
  });

  it("warns about an unused color without blocking", () => {
    const spare = { ...canon, palette: ["red", "blue", "green"] };
    expect(colorNonogramFormatProblems(spare)).toEqual([]);
    expect(colorNonogramWarnings(spare)).toEqual(["No clue uses green."]);
    expect(colorNonogramWarnings(canon)).toEqual([]);
  });

  it("reads and writes clue text, growing the palette", () => {
    for (const clue of [...sample.rowClues, ...sample.colClues]) {
      expect(parseClueText(formatClue(clue, sample.palette), sample.palette)).toEqual({ clue, palette: sample.palette });
    }
    expect(parseClueText("3 R, 12k", ["red"])).toEqual({ clue: [run(3, 1), run(12, 2)], palette: ["red", "black"] });
    expect(parseClueText("", ["red"])).toEqual({ clue: [], palette: ["red"] });
    expect(parseClueText("0", ["red"])).toEqual({ clue: [], palette: ["red"] });
    for (const text of ["3", "r3", "0r", "3z", "3r2"]) expect(parseClueText(text, ["red"])).toBeNull();
    expect(parseClueText("1a", COLOR_INKS.slice(0, 8).map((i) => i.name))).toBeNull();
  });

  it("removes only unused colors and trades names on a rename", () => {
    expect(removeColor(canon, 1)).toBe(canon);
    const wide = { ...canon, palette: ["green", "red", "blue"], rowClues: [[run(1, 2)]], colClues: [[run(1, 3)]] };
    expect(removeColor(wide, 1)).toEqual({ palette: ["red", "blue"], rowClues: [[run(1, 1)]], colClues: [[run(1, 2)]] });
    expect(renameColor(canon, 1, "pink").palette).toEqual(["pink", "blue"]);
    expect(renameColor(canon, 1, "blue").palette).toEqual(["blue", "red"]);
  });
});

it("board themes leave the puzzle's colors alone", () => {
  const src = readFileSync(resolve(__dirname, "../cosmetics.ts"), "utf8");
  const roles = src.slice(src.indexOf("const ROLE_COLORS"), src.indexOf("export interface LineStyle")).toLowerCase();
  for (const { hex, text } of COLOR_INKS) {
    expect(roles).not.toContain(`"${hex}"`);
    expect(roles).not.toContain(`"${text}"`);
  }
});
