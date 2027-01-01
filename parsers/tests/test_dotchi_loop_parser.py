"""Tests for the Dotchi Loop parser.

No OCR, so the whole pipeline is deterministic: the sample photos in ``docs/dotchi-loop/`` are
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

from puzzle_parsers.dotchi_loop.grid_detector import detect_dotchi_loop_grid
from puzzle_parsers.dotchi_loop.parser import DotchiLoopParser, probe_circle
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "dotchi-loop"
SAMPLES = ["board-dotchi-loop-1", "board-dotchi-loop-2", "board-dotchi-loop-3"]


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
    assert DotchiLoopParser()._parse_image(_image(name, size)).model_dump() == _canon(name)


@pytest.mark.parametrize("name", SAMPLES)
def test_circles_stand_well_clear_of_empty_cells_and_of_each_other(name):
    grid = detect_dotchi_loop_grid(_image(name, 2000))
    for r, row in enumerate(_canon(name)["cells"]):
        for c, kind in enumerate(row):
            ring, middle = probe_circle(grid, r, c)
            if kind == 0:
                assert ring.support < 0.5, (r, c)
            else:
                assert ring.support > 0.9, (r, c)
                assert middle > 0.9 if kind == 1 else middle < 0.4, (r, c)


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    validate_canon("dotchi-loop", _canon(name))
    assert DotchiLoopParser().validate(PuzzleData(puzzle_type="dotchi-loop", grid=_canon(name)))


def test_validate_rejects_misfit_or_dangling_walls_no_white_circle_or_wrong_type():
    def valid(cells=((0, 1, 2), (1, 0, 0)), h=((0, 0, 0),), v=((1, 0), (1, 0)), kind="dotchi-loop"):
        rows = [[list(row) for row in grid] for grid in (cells, h, v)]
        grid = {"cells": rows[0], "grids": {"h": rows[1], "v": rows[2]}}
        return DotchiLoopParser().validate(PuzzleData(puzzle_type=kind, grid=grid))

    assert valid()
    assert not valid(cells=((0, 3, 2), (1, 0, 0)))
    assert not valid(cells=((0, 2, 2), (0, 0, 0)))  # nothing to solve for
    assert not valid(h=((0, 0),))
    assert not valid(v=((1, 0), (0, 0)))  # ends inside the room
    assert not valid(kind="country-road")
