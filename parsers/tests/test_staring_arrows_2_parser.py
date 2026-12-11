"""Tests for the Staring Arrows 2 parser.

Akari's board: black and white cells, white numbers 0-4 on some black cells. The cell
colours are deterministic and pinned on the three photos in ``docs/staring-arrows-2/``
at full size and the Android upload size (2000px long side); every photo shows parts of
neighbouring puzzles (and a thumb over some). Sample 1's first border search at 2000px
took a box from the page's top rule down to the board; the search inside that box
finds the board. A live test (skipped without EasyOCR) reads every number and must
match the hand-checked ``<sample>.canon.json`` exactly. Each canon (and the rule
sheet's example) has exactly one solution (``*.solution.json``, found with CP-SAT),
which also checks the transcription and the rules.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.models import PuzzleData
from puzzle_parsers.staring_arrows_2.parser import StaringArrows2Parser
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "staring-arrows-2"
SAMPLES = [f"board-staring-arrows-2-{i}" for i in range(1, 4)]
SIZES = [None, 2000]


def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _canon(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


def _colours(cells: list[list[int]]) -> list[str]:
    return ["".join("." if v == -1 else "#" for v in row) for row in cells]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_the_grid_and_black_cells(name, size):
    got = StaringArrows2Parser()._parse_image(_image(name, size)).model_dump()
    assert _colours(got["cells"]) == _colours(_canon(name)["cells"])


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_number_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).model_dump() == _canon(name), name


@lru_cache(maxsize=1)
def _easyocr_parser() -> StaringArrows2Parser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return StaringArrows2Parser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", [*SAMPLES, "rule"])
def test_sample_canons_are_valid(name):
    canon = _canon(name)
    validate_canon("staring-arrows-2", canon)
    assert StaringArrows2Parser().validate(PuzzleData(puzzle_type="staring-arrows-2", grid=canon))


def test_validate_rejects_a_number_too_big_and_a_ragged_grid():
    parser = StaringArrows2Parser()
    board = lambda cells: PuzzleData(puzzle_type="staring-arrows-2", grid={"cells": cells})  # noqa: E731
    assert parser.validate(board([[2, -1], [-1, -1]]))
    assert not parser.validate(board([[3, -1], [-1, -1]]))
    assert not parser.validate(board([[-1, -1], [-1]]))
    assert not parser.validate(board([[-1]]))
