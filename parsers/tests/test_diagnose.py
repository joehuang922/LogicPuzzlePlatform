"""diagnose: point at the misread clue of an unsolvable board."""
import json
from pathlib import Path

import pytest

pytest.importorskip("pysat")

from puzzle_parsers.diagnose import diagnose, supports  # noqa: E402

FIXTURES = Path(__file__).resolve().parents[2] / "player/solver/src/plugins/yajilin/fixtures.json"


def _board(name: str) -> dict:
    fx = json.loads(FIXTURES.read_text())[name]
    cells = [[None] * fx["cols"] for _ in range(fx["rows"])]
    for r, c, d, n in fx["clues"]:
        cells[r][c] = {"dir": d, "num": n}
    return {"cells": cells}


def test_unsupported_type_is_none():
    assert not supports(1)
    assert diagnose(1, {}) is None


@pytest.mark.parametrize("name", ["small", "medium"])
def test_solvable_board_has_no_suspects(name):
    assert diagnose(13, _board(name)) == {"suspects": [], "conflict": []}


def test_flipped_arrow_is_a_suspect_and_the_read_fits():
    canon = _board("small")
    # (4, 3) is "3 right" in the fixture; read it pointing left, as a misread would.
    assert canon["cells"][4][3] == {"dir": "right", "num": 3}
    canon["cells"][4][3] = {"dir": "left", "num": 3}

    result = diagnose(13, canon)

    by_cell = {(s["row"], s["col"]): s for s in result["suspects"]}
    assert (4, 3) in by_cell
    assert {"dir": "right", "num": 3} in by_cell[(4, 3)]["fits"]
    assert {"row": 4, "col": 3} in result["conflict"]


def test_wrong_count_is_a_suspect():
    canon = _board("small")
    canon["cells"][2][5] = {"dir": "left", "num": 1}  # the fixture's count is 3

    result = diagnose(13, canon)

    by_cell = {(s["row"], s["col"]): s for s in result["suspects"]}
    assert (2, 5) in by_cell
    assert {"dir": "left", "num": 3} in by_cell[(2, 5)]["fits"]
