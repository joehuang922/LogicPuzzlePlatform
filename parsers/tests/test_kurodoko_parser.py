"""Tests for the Kurodoko parser.

Grid geometry is pinned on the sample scans in ``docs/kurodoko/`` at full size and the
Android upload size (2000px long side); every scan also shows parts of neighbouring
boards. Live tests (skipped without EasyOCR) read every clue and must match the
hand-checked ``<sample>.canon.json`` exactly: each has a unique solution
(``<sample>.solution.json``). No whole sample board has a two-digit clue, so those are
read off the two rows of puzzle 7 visible under puzzle 6.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.kurodoko.grid_detector import detect_kurodoko_grid
from puzzle_parsers.kurodoko.parser import _CLUE_MARGIN, KurodokoParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "kurodoko"
SAMPLES = ["board-kurodoko-1", "board-kurodoko-3", "board-kurodoko-6"]
# 1200 is well under any upload: circle arcs in the crop showed up as extra digits there.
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
    geom = detect_kurodoko_grid(_image(name, size))
    want = _expected(name)
    assert (len(geom.h_lines) - 1, len(geom.v_lines) - 1) == (len(want), len(want[0]))


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_clue_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = KurodokoParser(ocr_backend=_ocr())
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).cells == _expected(name), name


@pytest.mark.parametrize("scale", [1, 0.75, 0.5])
def test_reads_two_digit_clues_with_easyocr(scale):
    pytest.importorskip("easyocr")
    gray = cv2.cvtColor(_image("board-kurodoko-6", None), cv2.COLOR_BGR2GRAY)
    gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    h = [y * scale for y in (1994.5, 2072, 2149.5)]
    v = [x * scale for x in (174.5, *(251.5 + 78 * i for i in range(16)), 1499)]
    crops = [
        [crop_cell(gray, h[r], h[r + 1], v[c], v[c + 1], margin=_CLUE_MARGIN) for c in range(17)]
        for r in range(2)
    ]
    assert read_cells(_ocr(), crops, allow_multi_digits=True) == [
        [0, 0, 2, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 10, 6, 0, 0],
        [19, 0, 0, 0, 0, 0, 0, 11, 0, 0, 0, 0, 0, 8, 4, 0, 0],
    ]


@lru_cache(maxsize=1)
def _ocr():
    from puzzle_parsers.recognition import EasyOcrBackend

    return EasyOcrBackend()


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = json.loads((DOCS_DIR / f"{name}.canon.json").read_text())
    validate_canon("kurodoko", canon)
    assert KurodokoParser().validate(PuzzleData(puzzle_type="kurodoko", grid=canon))


def test_validate_rejects_no_clues_ragged_bad_values_or_wrong_type():
    parser = KurodokoParser()
    ok = {"cells": [[2, 0], [0, 3]]}
    assert parser.validate(PuzzleData(puzzle_type="kurodoko", grid=ok))
    for cells in ([[0, 0], [0, 0]], [[1, 2], [3]], [[-1, 0], [0, 2]]):
        assert not parser.validate(PuzzleData(puzzle_type="kurodoko", grid={"cells": cells}))
    assert not parser.validate(PuzzleData(puzzle_type="nurikabe", grid=ok))
