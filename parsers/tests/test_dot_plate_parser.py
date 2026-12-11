"""Tests for the Dot Plate parser.

Dots and given lines are read geometrically (no OCR), so the parse is deterministic and
pinned against the checked canons in ``docs/dot-plate/`` at full size and the Android
upload size (2000 px long side). Sample 1 has dots only; samples 2 and 3 have given lines,
and their photos show parts of neighbouring puzzles. Sample 1's warp cuts just inside the
border, leaving only a cap of each border dot. Each canon (and the rule sheet's example)
has exactly one solution (``*.solution.json``, found with CP-SAT), which also checks the
transcription and the rules.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import pytest

from puzzle_parsers.dot_plate.parser import DotPlateParser
from puzzle_parsers.models import PuzzleData

DOCS_DIR = Path(__file__).parents[2] / "docs" / "dot-plate"
SAMPLES = [f"board-dot-plate-{i}" for i in range(1, 4)]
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
def test_parse_matches_canon(name, size):
    board = DotPlateParser()._parse_image(_image(name, size))
    assert board.model_dump() == _expected(name)


@pytest.mark.parametrize("name", SAMPLES + ["rule"])
def test_canons_validate(name):
    parser = DotPlateParser()
    assert parser.validate(PuzzleData(puzzle_type="dot-plate", grid=_expected(name)))


def test_validate_rejects_corner_dot_and_four_lines():
    parser = DotPlateParser()
    corner = _expected("board-dot-plate-1")
    corner["dots"][0][0] = 1
    assert not parser.validate(PuzzleData(puzzle_type="dot-plate", grid=corner))
    four = _expected("board-dot-plate-1")
    four["dots"][1][1] = 1
    four["grids"]["h"][0][0] = four["grids"]["h"][0][1] = 1
    four["grids"]["v"][0][0] = four["grids"]["v"][1][0] = 1
    assert not parser.validate(PuzzleData(puzzle_type="dot-plate", grid=four))
