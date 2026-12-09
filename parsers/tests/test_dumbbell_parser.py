"""Tests for the Dumbbell parser.

Geometry and walls are deterministic and pinned against the checked canons in
``docs/dumbbell/`` at full size and the Android upload size (2000 px long side). Every photo
also shows parts of neighbouring boards (sample 1 the rule example and its answer). Each
canon has a unique solution under the four rules (``*.solution.json``), which also checks
the transcription.

Room numbers come from EasyOCR, so ``read_grid_clues`` is replaced by a spy returning the
canon's numbers, as in Country Road's tests; the tests cover geometry, walls and how reads
become the canon. (EasyOCR wasn't installed where the parser was written, so its live reads
of these photos are unchecked.)
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import pytest

from puzzle_parsers.country_road.parser import room_ids
from puzzle_parsers.dumbbell import parser as dp
from puzzle_parsers.dumbbell.parser import DumbbellParser
from puzzle_parsers.models import PuzzleData

DOCS_DIR = Path(__file__).parents[2] / "docs" / "dumbbell"
SAMPLES = [f"board-dumbbell-{i}" for i in range(1, 5)]
SIZES = [None, 2000]


class _Ocr:
    """Stands in for the backend: the spy never calls it."""


def _expected(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


def _image(name: str, size: int | None):
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if size is not None:
        f = size / max(image.shape[:2])
        image = cv2.resize(image, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    return image


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_parse_matches_canon_with_reads_stubbed(name, size, monkeypatch):
    expected = _expected(name)

    def spy(ocr, image, h_lines, v_lines, *, allow_multi_digits, allow_zero=False, max_value=None):
        assert allow_multi_digits and not allow_zero
        assert (len(h_lines) - 1, len(v_lines) - 1) == (len(expected["cells"]), len(expected["cells"][0]))
        return [[v if v > 0 else 0 for v in row] for row in expected["cells"]]

    monkeypatch.setattr(dp, "read_grid_clues", spy)
    board = DumbbellParser(ocr_backend=_Ocr())._parse_image(_image(name, size))
    assert board.model_dump() == expected


def test_second_read_in_a_room_is_dropped(monkeypatch):
    name = SAMPLES[0]
    expected = _expected(name)

    def spy(ocr, image, h_lines, v_lines, **kwargs):
        cells = [row[:] for row in expected["cells"]]
        cells[0][1] = 7  # same room as the 3 at (0, 0)
        cells[1][1] = -1  # an unreadable cell
        return cells

    monkeypatch.setattr(dp, "read_grid_clues", spy)
    board = DumbbellParser(ocr_backend=_Ocr())._parse_image(_image(name, 2000))
    assert board.cells == expected["cells"]


@pytest.mark.parametrize("name", SAMPLES + ["board-dumbbell-example"])
def test_solution_keeps_the_rules(name):
    canon = _expected(name)
    dumbbells = json.loads((DOCS_DIR / f"{name}.solution.json").read_text())["dumbbells"]
    cells, h, v = canon["cells"], canon["grids"]["h"], canon["grids"]["v"]
    rows, cols = len(cells), len(cells[0])
    ids = room_ids(rows, cols, h, v)
    rooms = {i for row in ids for i in row}
    assert len(dumbbells) == len(rooms)
    covered: set[tuple[int, int]] = set()
    ends: set[tuple[int, int]] = set()
    used: set[int] = set()
    for r1, c1, r2, c2 in dumbbells:
        assert r1 == r2 or c1 == c2
        span = [(r, c) for r in range(min(r1, r2), max(r1, r2) + 1) for c in range(min(c1, c2), max(c1, c2) + 1)]
        assert len(span) >= 3
        assert not covered & set(span)
        covered |= set(span)
        room = ids[r1][c1]
        assert ids[r2][c2] == room and room not in used
        used.add(room)
        numbers = [cells[r][c] for r in range(rows) for c in range(cols) if ids[r][c] == room and cells[r][c]]
        if numbers:
            assert len(span) == numbers[0]
        ends |= {(r1, c1), (r2, c2)}
    for r, c in ends:
        assert not {(r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)} & ends


def test_validate():
    p = DumbbellParser()
    ok = _expected("board-dumbbell-example")
    assert p.validate(PuzzleData(puzzle_type="dumbbell", grid=ok))
    big = json.loads(json.dumps(ok))
    big["cells"][0][0] = 9  # longer than its 3-cell room: allowed, the bar may leave it
    assert p.validate(PuzzleData(puzzle_type="dumbbell", grid=big))
    two = json.loads(json.dumps(ok))
    two["cells"][0][1] = 3
    dangling = json.loads(json.dumps(ok))
    dangling["grids"]["h"][2][2] = 1  # inside the middle room
    for bad in (two, dangling):
        assert not p.validate(PuzzleData(puzzle_type="dumbbell", grid=bad)), bad
