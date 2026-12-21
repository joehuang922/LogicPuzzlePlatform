import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { coverDoubleChoco } from "./cover";
import { DoubleChocoCanon, DoubleChocoModel, DoubleChocoSolution } from "./model";

/** Failed-room probing at every node covers the clue cells with at most this many rooms. */
const PROBE_ROOMS = 50;

/** The room search's share of the budget before the exact cover takes over. */
const SEARCH_MS = 5_000;

/**
 * The gate's search for Double Choco: the drivers' depth-first count up to two, except
 * that a board whose free cells fall into several areas solves each area on its own (no
 * room crosses a placed room, so they are independent) and multiplies the counts. On a
 * big board this keeps a dead end in one area from being searched again under every
 * choice made in the others.
 *
 * Most boards finish in well under a second. One that doesn't within half the budget
 * (at most SEARCH_MS) goes to the exact cover (cover.ts) for the rest: the search
 * re-enters the same dead ends under every guess, which the cover's clause learning
 * doesn't. A `maxNodes` budget stays deterministic: running out of nodes is "unknown".
 */
export function classifyDoubleChoco(canon: DoubleChocoCanon, budget?: SearchBudget): { verdict: Verdict; solution: DoubleChocoSolution | null } {
  const deadline = budget?.deadline;
  let nodes = 0;
  let searchUntil: number | undefined;
  const tick = () => {
    nodes++;
    if (budget?.maxNodes !== undefined && nodes > budget.maxNodes) throw new NodesExhausted();
    if (searchUntil !== undefined && Date.now() >= searchUntil) throw new SearchBudgetExceeded(nodes);
  };
  try {
    const root = DoubleChocoModel.fromCanon(canon, budget);
    const now = Date.now();
    searchUntil = now + Math.min(SEARCH_MS, deadline === undefined ? Infinity : (deadline - now) / 2);
    root.setDeadline(Math.min(searchUntil, deadline ?? Infinity));
    try {
      const { n, owner } = count(root, tick);
      if (n === 1) return { verdict: "unique", solution: root.solutionFor(owner!) };
      return { verdict: n === 0 ? "none" : "multiple", solution: null };
    } catch (err) {
      if (!(err instanceof SearchBudgetExceeded)) throw err;
    }
    root.setDeadline(deadline);
    const { verdict, owner } = coverDoubleChoco(root.probe(PROBE_ROOMS), deadline);
    return { verdict, solution: owner ? root.solutionFor(owner) : null };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded || err instanceof NodesExhausted) return { verdict: "unknown", solution: null };
    throw err;
  }
}

/** The budget's node cap ran out: no fallback, so the cap gives the same verdict every run. */
class NodesExhausted extends Error {}

/** Solutions of `m` up to two, with the room ids of the first. */
function count(m: DoubleChocoModel, tick: () => void): { n: number; owner: Int32Array | null } {
  tick();
  if (!m.isDead()) m = m.probe(PROBE_ROOMS);
  if (m.isDead()) return { n: 0, owner: null };
  if (m.isSolved()) return { n: 1, owner: m.owners() };

  const areas = m.freeAreas();
  if (areas.length > 1) {
    // Smallest first: a small area with no answer settles the board soonest.
    areas.sort((a, b) => a.length - b.length);
    const owner = Int32Array.from(m.owners());
    let n = 1;
    for (const area of areas) {
      const sub = count(m.restrict(area), tick);
      if (sub.n === 0) return { n: 0, owner: null };
      n = Math.min(2, n * sub.n);
      if (sub.owner) for (const x of area) owner[x] = sub.owner[x];
    }
    return { n, owner: n === 1 ? owner : null };
  }

  const branch = m.selectBranch();
  if (!branch) return { n: 0, owner: null };
  let n = 0;
  let owner: Int32Array | null = null;
  for (const value of branch.candidates) {
    const sub = count(m.assign(branch.id, value) as DoubleChocoModel, tick);
    if (sub.n > 0 && !owner) owner = sub.owner;
    n += sub.n;
    if (n >= 2) return { n: 2, owner: null };
  }
  return { n, owner };
}
