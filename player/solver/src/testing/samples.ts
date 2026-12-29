import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { gate } from "../gate";

/** The boards in docs/<dir> that have a checked answer, straight from the docs. */
export function samples(dir: string): { name: string; canon: any; solution: any }[] {
  const docs = new URL(`../../../../docs/${dir}/`, import.meta.url);
  const read = (file: string) => JSON.parse(readFileSync(new URL(file, docs), "utf8"));
  return readdirSync(docs)
    .filter((file) => file.endsWith(".solution.json"))
    .map((file) => {
      const name = file.replace(".solution.json", "");
      return { name, canon: read(`${name}.canon.json`), solution: read(file) };
    });
}

/**
 * Tests that the gate gives each sample's checked answer, and "unknown" out of time. `shape`
 * turns a stored answer into solution_repr where the two differ.
 */
export function gateSolvesSamples(type: number, dir: string, shape: (solution: any) => unknown = (s) => s): void {
  const boards = samples(dir);
  it.each(boards)("finds the checked answer of $name", ({ canon, solution }) => {
    expect(gate(type, canon)).toEqual({ verdict: "unique", solution: shape(solution) });
  });

  it("is 'unknown' when the budget runs out", () => {
    expect(gate(type, boards[0].canon, { deadline: Date.now() - 1 })).toEqual({ verdict: "unknown", solution: null });
  });
}
