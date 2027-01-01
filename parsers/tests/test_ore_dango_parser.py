"""Tests for the Ore Dango parser.

Circle, lattice and line detection is deterministic and pinned against the
hand-checked canons in ``docs/ore-dango/`` at full size and the Android upload
size (2000 px). Every sample has a neighbouring puzzle in frame: in the first
it starts 1.5 pitches below the board (only the lattice test keeps it out), in
the third the previous puzzle ends three pitches above. Lines cross as
overpasses and run diagonally past neighbouring circles. In the fourth a line bends
on an empty lattice point.

Numbers come from EasyOCR, so ``read_cells`` is replaced by a spy that hands
each circle the canon's number. (Live EasyOCR reads of the first three samples
matched the canons exactly at full size and 2000 px when the parser was written.)
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import pytest

from puzzle_parsers.models import PuzzleData
from puzzle_parsers.ore_dango import parser as odp
from puzzle_parsers.ore_dango.grid_detector import detect_ore_dango
from puzzle_parsers.ore_dango.parser import OreDangoParser

DOCS_DIR = Path(__file__).parents[2] / "docs" / "ore-dango"
SAMPLES = ["board-ore-dango-1", "board-ore-dango-2", "board-ore-dango-3", "board-ore-dango-4"]
SIZES = [None, 2000]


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
    geom = detect_ore_dango(_image(name, size))
    assert (geom.rows, geom.cols) == (len(expected["circles"]), len(expected["circles"][0]))
    assert geom.links == expected["links"]

    def spy(ocr, rois, *, allow_multi_digits, allow_zero=False, max_value=None):
        assert allow_multi_digits and allow_zero and max_value is None
        assert len(rois) == 1 and len(rois[0]) == len(geom.circles)
        return [[expected["clues"][c.row][c.col] for c in geom.circles]]

    monkeypatch.setattr(odp, "read_cells", spy)
    monkeypatch.setattr(odp, "detect_ore_dango", lambda img, debug_dir=None: geom)
    board = OreDangoParser()._parse_image(_image(name, size))
    assert board.model_dump() == expected


def test_crop_keeps_the_ring_out(monkeypatch):
    seen = []
    monkeypatch.setattr(odp, "read_cells", lambda ocr, rois, **kw: seen.append(rois) or [[-1 for _ in rois[0]]])
    board = OreDangoParser()._parse_image(_image("board-ore-dango-1", 2000))
    assert {v for row in board.clues for v in row} == {-1}
    # An empty circle's crop (R1C3) is blank paper: ring and lines are whited out.
    geom = detect_ore_dango(_image("board-ore-dango-1", 2000))
    k = next(i for i, c in enumerate(geom.circles) if (c.row, c.col) == (0, 2))
    assert (seen[0][0][k] < 128).mean() < 0.01


def test_validate():
    p = OreDangoParser()

    def grid(circles, clues, links=()):
        return PuzzleData(puzzle_type="ore-dango", grid={"circles": circles, "clues": clues, "links": list(links)})

    assert p.validate(grid([[1, 1], [1, 0]], [[2, -1], [-1, -1]], [[0, 0, 0, 1]]))
    assert not p.validate(grid([[1, 1], [1, 0]], [[-1, -1], [-1, 3]]))  # number with no circle
    assert not p.validate(grid([[1, 1], [1]], [[-1, -1], [-1]]))  # ragged
    assert not p.validate(grid([[1]], [[-1]]))  # too small
    assert not p.validate(grid([[0, 0], [0, 1]], [[-1, -1], [-1, -1]]))  # empty outer row and column
