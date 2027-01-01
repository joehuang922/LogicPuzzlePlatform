"""Tests for the Middle Loop parser.

No OCR, so the whole pipeline is deterministic: the sample photos in ``docs/middle-loop/`` are
pinned exactly at full size, the Android upload size (2000px long side) and 1200px. Every photo
also shows parts of neighbouring boards. Each canon was checked against its photo and solved
with CP-SAT, and has a unique solution (``*.solution.json``).
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.middle_loop.grid_detector import detect_middle_loop_grid
from puzzle_parsers.middle_loop.parser import MiddleLoopParser, _places, dot_ratio
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "middle-loop"
SAMPLES = ["board-middle-loop-1", "board-middle-loop-2", "board-middle-loop-3"]


def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _canon(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", [None, 2000, 1200])
def test_reads_the_board(name, size):
    assert MiddleLoopParser()._parse_image(_image(name, size)).model_dump() == _canon(name)


@pytest.mark.parametrize("name", SAMPLES)
def test_dots_stand_well_clear_of_everything_else(name):
    grid = detect_middle_loop_grid(_image(name, 2000))
    dots = {(d["dr"], d["dc"]) for d in _canon(name)["dots"]}
    ratios = {at: dot_ratio(grid, *at) for at in _places(grid.cols, grid.rows)}
    assert max(ratios[at] for at in dots) < 0.35
    assert min(ratio for at, ratio in ratios.items() if at not in dots) > 0.65


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    validate_canon("middle-loop", _canon(name))
    assert MiddleLoopParser().validate(PuzzleData(puzzle_type="middle-loop", grid=_canon(name)))


def test_validate_rejects_dots_off_their_places_doubles_none_or_wrong_type():
    def valid(*dots, kind="middle-loop"):
        grid = {"width": 4, "height": 3, "dots": [{"dr": dr, "dc": dc} for dr, dc in dots]}
        return MiddleLoopParser().validate(PuzzleData(puzzle_type=kind, grid=grid))

    assert valid((1, 1), (1, 2), (2, 1), (5, 7))
    for dots in ([(2, 2)], [(0, 1)], [(6, 1)], [(1, 8)], [(1, 2), (1, 2)], []):
        assert not valid(*dots)
    assert not valid((1, 1), kind="kuralin")
