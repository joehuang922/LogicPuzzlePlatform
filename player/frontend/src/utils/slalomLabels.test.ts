import { describe, expect, it } from "vitest";
import { SlalomGate } from "../types/canon";
import { slalomGateLabels } from "./slalomLabels";

const h = (line: number, from: number, to: number, number: number | null): SlalomGate =>
  ({ orientation: "h", line, from, to, number });
const at = (cells: number[][], gates: SlalomGate[]) =>
  slalomGateLabels(cells, gates).map((l) => `${gates[l.gate].number}${l.arrow}${l.r},${l.c}`);

describe("slalomGateLabels", () => {
  it("labels both ends of a gate", () => {
    expect(at([[1, 0, 1]], [h(0, 1, 1, 4)])).toEqual(["4→0,0", "4←0,2"]);
  });

  it("leaves a wall shared by two numbered gates blank", () => {
    expect(at([[1, 0, 1, 0, 1]], [h(0, 1, 1, 1), h(0, 3, 3, 2)])).toEqual(["1→0,0", "2←0,4"]);
  });

  it("does not count an unnumbered gate as sharing", () => {
    expect(at([[1, 0, 1, 0, 1]], [h(0, 1, 1, 1), h(0, 3, 3, null)])).toEqual(["1→0,0", "1←0,2"]);
  });

  it("shows nothing for a gate whose walls are all shared", () => {
    expect(at([[1, 0, 1, 0, 1, 0, 1]], [h(0, 1, 1, 1), h(0, 3, 3, 2), h(0, 5, 5, 3)]))
      .toEqual(["1→0,0", "3←0,6"]);
  });
});
