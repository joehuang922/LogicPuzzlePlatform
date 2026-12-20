"""The SAT encoding a puzzle type hands to ``diagnose``, and a counting helper."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Iterator

# Adds one clause to the live solver (for counters built after it started).
AddClause = Callable[[list[int]], None]


@dataclass
class Encoding:
    # CNF clauses (lists of DIMACS literals).
    clauses: list[list[int]] = field(default_factory=list)
    # Selector literal -> (row, col) of its clue. Assumed true, the clue holds;
    # false, the clue is relaxed: still a clue cell, but with no count.
    selectors: dict[int, tuple[int, int]] = field(default_factory=dict)
    # (row, col, add) -> each other value the clue could take, with the assumptions
    # that put it in force (solved with that clue's selector false). Clauses it needs
    # go through ``add``.
    alternatives: Callable[[int, int, AddClause], Iterator[tuple[dict, list[int]]]] = (
        lambda r, c, add: iter(())
    )
    # How far a candidate value is from the read one (smaller sorts first).
    distance: Callable[[int, int, dict], int] = lambda r, c, v: 0


class Vars:
    """Fresh DIMACS variable numbers."""

    def __init__(self) -> None:
        self.top = 0

    def new(self) -> int:
        self.top += 1
        return self.top


def unary_count(lits: list[int], vars: Vars, add: AddClause) -> list[int]:
    """Totalizer over ``lits``: returns ``out`` with ``out[k-1]`` <=> at least k true.

    Both directions are encoded, so assuming ``out[n-1]`` and ``-out[n]`` forces
    exactly n. The outputs only name counts: adding these clauses constrains nothing.
    """
    if not lits:
        return []
    if len(lits) == 1:
        return [lits[0]]
    mid = len(lits) // 2
    a = unary_count(lits[:mid], vars, add)
    b = unary_count(lits[mid:], vars, add)
    out = [vars.new() for _ in range(len(a) + len(b))]
    for i in range(len(a) + 1):
        for j in range(len(b) + 1):
            # At least i in a and j in b -> at least i + j.
            if i + j >= 1:
                clause = [out[i + j - 1]]
                if i:
                    clause.append(-a[i - 1])
                if j:
                    clause.append(-b[j - 1])
                add(clause)
            # At most i in a and j in b -> at most i + j.
            if i + j + 1 <= len(out):
                clause = [-out[i + j]]
                if i < len(a):
                    clause.append(a[i])
                if j < len(b):
                    clause.append(b[j])
                add(clause)
    return out


def exactly(out: list[int], n: int) -> list[int] | None:
    """Assumption literals forcing exactly ``n`` on a ``unary_count``; None if impossible."""
    if n < 0 or n > len(out):
        return None
    lits = []
    if n >= 1:
        lits.append(out[n - 1])
    if n < len(out):
        lits.append(-out[n])
    return lits
