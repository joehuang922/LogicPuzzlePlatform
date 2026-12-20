"""Yajilin (type 13) rules as CNF, for ``diagnose``.

Per cell: ``shaded`` and the four loop edges to its neighbours. A clue cell is never
shaded and has no edges. An empty cell is either shaded (no edges) or on the loop
(exactly two). Shaded cells don't touch. A clue holds exactly ``num`` shaded cells in
its direction, up to the edge of the grid. The loop being one connected loop is not
encoded (the solver gate checks it).
"""
from __future__ import annotations

from typing import Iterator

from puzzle_parsers.diagnose.encoding import AddClause, Encoding, Vars, exactly, unary_count

_DIRS = {"up": (-1, 0), "down": (1, 0), "left": (0, -1), "right": (0, 1)}


def encode_yajilin(canon: dict) -> Encoding:
    cells = canon["cells"]
    rows = len(cells)
    cols = len(cells[0]) if rows else 0
    vars = Vars()
    enc = Encoding()
    add = enc.clauses.append

    shaded = [[vars.new() for _ in range(cols)] for _ in range(rows)]
    h_edge = [[vars.new() for _ in range(cols - 1)] for _ in range(rows)]
    v_edge = [[vars.new() for _ in range(cols)] for _ in range(rows - 1)]

    def edges_of(r: int, c: int) -> list[int]:
        out = []
        if c + 1 < cols:
            out.append(h_edge[r][c])
        if c > 0:
            out.append(h_edge[r][c - 1])
        if r + 1 < rows:
            out.append(v_edge[r][c])
        if r > 0:
            out.append(v_edge[r - 1][c])
        return out

    def line(r: int, c: int, direction: str) -> list[int]:
        dr, dc = _DIRS[direction]
        out = []
        rr, cc = r + dr, c + dc
        while 0 <= rr < rows and 0 <= cc < cols:
            if not cells[rr][cc]:
                out.append(shaded[rr][cc])
            rr, cc = rr + dr, cc + dc
        return out

    for r in range(rows):
        for c in range(cols):
            clue = cells[r][c]
            if clue:
                add([-shaded[r][c]])
                for e in edges_of(r, c):
                    add([-e])
                sel = vars.new()
                enc.selectors[sel] = (r, c)
                force = exactly(unary_count(line(r, c, clue["dir"]), vars, add), clue["num"])
                if force is None:
                    add([-sel])  # the count can't fit: the clue can only be relaxed
                else:
                    for lit in force:
                        add([-sel, lit])
                continue
            if c + 1 < cols and not cells[r][c + 1]:
                add([-shaded[r][c], -shaded[r][c + 1]])
            if r + 1 < rows and not cells[r + 1][c]:
                add([-shaded[r][c], -shaded[r + 1][c]])
            edges = edges_of(r, c)
            for e in edges:
                add([-shaded[r][c], -e])
            # Not shaded -> exactly two edges (fewer than two neighbours: shaded).
            count = unary_count(edges, vars, add)
            if len(count) < 2:
                add([shaded[r][c]])
                continue
            add([shaded[r][c], count[1]])
            if len(count) > 2:
                add([shaded[r][c], -count[2]])

    def capacity(r: int, c: int, direction: str) -> int:
        # Most shaded cells the line can hold: every other cell of each run of empty
        # cells (a clue cell ends a run, so the cells on either side may both be shaded).
        dr, dc = _DIRS[direction]
        total = run = 0
        rr, cc = r + dr, c + dc
        while 0 <= rr < rows and 0 <= cc < cols:
            if cells[rr][cc]:
                total += (run + 1) // 2
                run = 0
            else:
                run += 1
            rr, cc = rr + dr, cc + dc
        return total + (run + 1) // 2

    def alternatives(r: int, c: int, add_live: AddClause) -> Iterator[tuple[dict, list[int]]]:
        read = cells[r][c]
        for direction in _DIRS:
            cand = line(r, c, direction)
            count = unary_count(cand, vars, add_live)
            for num in range(capacity(r, c, direction) + 1):
                if direction == read["dir"] and num == read["num"]:
                    continue
                force = exactly(count, num)
                if force is not None:
                    yield {"dir": direction, "num": num}, force

    def distance(r: int, c: int, value: dict) -> int:
        read = cells[r][c]
        return (
            10 * (value["dir"] != read["dir"])
            + 10 * (value["num"] != read["num"])
            + abs(value["num"] - read["num"])
        )

    enc.alternatives = alternatives
    enc.distance = distance
    return enc
