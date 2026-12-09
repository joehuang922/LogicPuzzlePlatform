"""Tests for the Three-way Road parser.

The read is deterministic (no OCR or Gemini): board size, ▽ cells and circles are pinned
against the hand-checked canons in ``docs/three-way-road/`` at full size, the Android
upload size (2000px long side) and 1080px. Each photo also shows parts of other boards;
under puzzle 1 sits the wider puzzle 2, whose side borders the projection box must not
take for puzzle 1's. Every pinned canon has exactly one solution under the type's rules
(``*.solution.json``).
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.models import PuzzleData
from puzzle_parsers.three_way_road.grid_detector import is_triangle
from puzzle_parsers.three_way_road.parser import ThreeWayRoadParser

DOCS_DIR = Path(__file__).parents[2] / "docs" / "three-way-road"
SAMPLES = [f"board-three-way-road-{i}" for i in range(1, 6)]


def _resize_long_side(image, long_side: int):
    h, w = image.shape[:2]
    s = long_side / max(h, w)
    return cv2.resize(image, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)


def _sorted(canon: dict) -> dict:
    return {
        **canon,
        "triangles": sorted(canon["triangles"]),
        "circles": sorted(canon["circles"], key=lambda c: (c["dr"], c["dc"])),
    }


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("long_side", [None, 2000, 1080])
def test_parse_matches_canon(name, long_side):
    expected = json.loads((DOCS_DIR / f"{name}.canon.json").read_text())
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        image = _resize_long_side(image, long_side)
    board = ThreeWayRoadParser()._parse_image(image)
    assert _sorted(board.model_dump()) == _sorted(expected)


def test_is_triangle():
    blank = np.full((60, 60), 250, np.uint8)
    assert not is_triangle(blank)
    tri = blank.copy()
    cv2.polylines(tri, [np.int32([[8, 10], [52, 10], [30, 50]])], True, 0, 2)
    assert is_triangle(tri)
    square = blank.copy()
    cv2.rectangle(square, (10, 10), (50, 50), 0, 2)
    assert not is_triangle(square)


def test_validate():
    p = ThreeWayRoadParser()
    good = {
        "width": 3,
        "height": 3,
        "triangles": [[1, 1]],
        "circles": [{"dr": 2, "dc": 2, "color": 1}, {"dr": 1, "dc": 2, "color": 2}],
    }
    assert p.validate(PuzzleData(puzzle_type="three-way-road", grid=good))
    centre = {**good, "circles": [{"dr": 1, "dc": 1, "color": 0}]}
    twice = {**good, "circles": [{"dr": 2, "dc": 2, "color": 0}, {"dr": 2, "dc": 2, "color": 1}]}
    outside = {**good, "circles": [{"dr": 6, "dc": 2, "color": 0}]}
    off_board = {**good, "triangles": [[3, 0]]}
    dup = {**good, "triangles": [[1, 1], [1, 1]]}
    for bad in (centre, twice, outside, off_board, dup):
        assert not p.validate(PuzzleData(puzzle_type="three-way-road", grid=bad)), bad
