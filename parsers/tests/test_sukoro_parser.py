"""Tests for the Sukoro parser.

Grid geometry is pinned on the sample scans in ``docs/sukoro/`` at full size, the Android
upload size (2000px long side) and 1200px; two scans also show part of a neighbouring board.
Live tests (skipped without EasyOCR) read every given and must match the hand-checked
``<sample>.canon.json`` exactly: each has a unique solution (``<sample>.solution.json``).
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.sukoro.grid_detector import detect_sukoro_grid
from puzzle_parsers.sukoro.parser import SukoroParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "sukoro"
SAMPLES = ["board-sukoro-1", "board-sukoro-2", "board-sukoro-3"]
SIZES = [None, 2000, 1200]


def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _expected(name: str) -> list[list[int]]:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())["cells"]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_the_whole_board(name, size):
    geom = detect_sukoro_grid(_image(name, size))
    want = _expected(name)
    assert (len(geom.h_lines) - 1, len(geom.v_lines) - 1) == (len(want), len(want[0]))


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_given_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = SukoroParser(ocr_backend=_ocr())
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).cells == _expected(name), name


@lru_cache(maxsize=1)
def _ocr():
    from puzzle_parsers.recognition import EasyOcrBackend

    return EasyOcrBackend()


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = json.loads((DOCS_DIR / f"{name}.canon.json").read_text())
    validate_canon("sukoro", canon)
    assert SukoroParser().validate(PuzzleData(puzzle_type="sukoro", grid=canon))


def test_validate_rejects_no_givens_ragged_bad_values_or_wrong_type():
    parser = SukoroParser()
    ok = {"cells": [[2, 0], [0, 3]]}
    assert parser.validate(PuzzleData(puzzle_type="sukoro", grid=ok))
    for cells in ([[0, 0], [0, 0]], [[1, 2], [3]], [[5, 0], [0, 2]]):
        assert not parser.validate(PuzzleData(puzzle_type="sukoro", grid={"cells": cells}))
    assert not parser.validate(PuzzleData(puzzle_type="nurikabe", grid=ok))
