/**
 * Links a relay (utils/relay.ts linkRelay) off the page's thread: each board is
 * solved by the registration gate, which on a phone can take seconds a board.
 *
 * In: { boards: LinkInput[], carried: [letter, digit][] }.
 * Out: { result: LinkedBoard[] } or { error: string }.
 */
import { gate } from "@puzzle/solver";
import { LinkInput, linkRelay } from "../utils/relay";

const scope = self as unknown as {
  postMessage(message: unknown): void;
  onmessage: ((e: MessageEvent<{ boards: LinkInput[]; carried: [string, number][] }>) => void) | null;
};

scope.onmessage = (e) => {
  try {
    const result = linkRelay(
      e.data.boards,
      (type, canon) => {
        const g = gate(type, canon);
        return g && { verdict: g.verdict, solution: g.solution };
      },
      new Map(e.data.carried),
    );
    scope.postMessage({ result });
  } catch (err) {
    scope.postMessage({ error: err instanceof Error ? err.message : String(err) });
  }
};
