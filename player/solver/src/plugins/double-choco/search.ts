import { SearchBudget, SearchBudgetExceeded, Verdict } from "../../drivers";
import { DoubleChocoCanon, DoubleChocoModel, DoubleChocoSolution } from "./model";

/** Failed-room probing at every node covers the clue cells with at most this many rooms. */
const PROBE_ROOMS = 50;

/**
 * The gate's search for Double Choco: the drivers' depth-first count up to two, except
 * that a board whose free cells fall into several areas solves each area on its own (no
 * room crosses a placed room, so they are independent) and multiplies the counts. On a
 * big board this keeps a dead end in one area from being searched again under every
 * choice made in the others.
 */
export function classifyDoubleChoco(canon: DoubleChocoCanon, budget?: SearchBudget): { verdict: Verdict; solution: DoubleChocoSolution | null } {
  let nodes = 0;
  const tick = () => {
    nodes++;
    if (budget?.maxNodes !== undefined && nodes > budget.maxNodes) throw new SearchBudgetExceeded(nodes);
    if (budget?.deadline !== undefined && Date.now() >= budget.deadline) throw new SearchBudgetExceeded(nodes);
  };
  try {
    const root = DoubleChocoModel.fromCanon(canon, budget);
    const { n, owner } = count(root, tick);
    if (n === 1) return { verdict: "unique", solution: root.solutionFor(owner!) };
    return { verdict: n === 0 ? "none" : "multiple", solution: null };
  } catch (err) {
    if (err instanceof SearchBudgetExceeded) return { verdict: "unknown", solution: null };
    throw err;
  }
}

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
