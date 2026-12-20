"""Point at the misread clues of a board the solver gate found unsolvable.

When the server's gate proves a parsed board has no solution, some clue was misread,
but on a big board the admin can't tell which. ``diagnose`` encodes the puzzle's
rules for a SAT solver, with each clue switchable off ("relaxed": still a clue cell,
its count unknown), and returns:

- ``suspects``: clues that, relaxed on their own, leave the rest consistent: if one
  clue was misread, it is one of these. Each lists the values (``fits``) it could
  take instead to make the board consistent, closest to the read first.
- ``conflict``: a small set of clues that can't all hold (an unsatisfiable core,
  shrunk as far as the time budget allows). With two or more misreads there may be
  no single suspect; the misreads are then among these.

The encodings check the puzzle's local rules only, not e.g. a single connected loop,
so a board can be rejected by the gate yet consistent here: then both lists are empty.

Add a puzzle type by giving it an encoder in ``_ENCODERS``.
"""
from __future__ import annotations

import time
from typing import Callable

from puzzle_parsers.diagnose.encoding import Encoding
from puzzle_parsers.diagnose.yajilin import encode_yajilin

_ENCODERS: dict[int, Callable[[dict], Encoding]] = {
    13: encode_yajilin,
}


def supports(puzzle_type: int) -> bool:
    return puzzle_type in _ENCODERS


def diagnose(puzzle_type: int, canon: dict, budget_s: float = 30.0) -> dict | None:
    """Suspect clues of an unsolvable ``canon``; None when the type has no encoder."""
    encoder = _ENCODERS.get(puzzle_type)
    if encoder is None:
        return None
    from pysat.solvers import Cadical153

    deadline = time.monotonic() + budget_s
    enc = encoder(canon)
    all_on = list(enc.selectors)
    with Cadical153(bootstrap_with=enc.clauses) as solver:
        if solver.solve(assumptions=all_on):
            return {"suspects": [], "conflict": []}
        core = [s for s in all_on if s in set(solver.get_core() or all_on)]

        # A misread clue is in every core, so only the core's clues can be suspects.
        suspects = []
        for s in core:
            if time.monotonic() > deadline:
                break
            if solver.solve(assumptions=[x for x in all_on if x != s]):
                suspects.append(s)

        conflict = _shrink(solver, core, deadline)

        out_suspects = []
        for s in suspects:
            row, col = enc.selectors[s]
            others = [x for x in all_on if x != s]
            fits = []
            for value, assumptions in enc.alternatives(row, col, solver.add_clause):
                if time.monotonic() > deadline:
                    break
                if solver.solve(assumptions=others + assumptions):
                    fits.append(value)
            fits.sort(key=lambda v: enc.distance(row, col, v))
            out_suspects.append({"row": row, "col": col, "fits": fits})

    return {
        "suspects": sorted(out_suspects, key=lambda s: (s["row"], s["col"])),
        "conflict": sorted(
            ({"row": r, "col": c} for r, c in (enc.selectors[s] for s in conflict)),
            key=lambda p: (p["row"], p["col"]),
        ),
    }


def _shrink(solver, core: list[int], deadline: float) -> list[int]:
    """Drop clues from ``core`` while it stays unsatisfiable, until the deadline."""
    core = list(core)
    i = 0
    while i < len(core) and time.monotonic() < deadline:
        trial = core[:i] + core[i + 1:]
        if solver.solve(assumptions=trial):
            i += 1
        else:
            smaller = set(solver.get_core() or trial)
            core = [s for s in trial if s in smaller]
    return core
