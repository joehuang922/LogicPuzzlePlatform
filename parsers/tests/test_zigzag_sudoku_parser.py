"""Tests for the zigzag sudoku parser.

Grid geometry and the room walls are deterministic and pinned on the real
sample photos in ``docs/zigzag-sudoku/`` at full size and the Android upload
size (2000px long side). The photos show page text, a cut-off row of the
previous board (board 2) and the next question's header (board 3), which
guards that the detector picks the main board. A live test (skipped without
EasyOCR) reads every given and must match the hand-checked
``<sample>.canon.json`` exactly; each pinned canon has a unique solution
(checked in ``player/solver``'s zigzag-sudoku tests).

On all three photos the warp cuts the top border off, so the top line is kept
at the image edge rather than moved onto the first row's digit tops (which cut
board 1's top-left 8 into a 6).
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon
from puzzle_parsers.zigzag_sudoku.grid_detector import detect_zigzag_sudoku_grid
from puzzle_parsers.zigzag_sudoku.parser import ZigzagSudokuParser

DOCS_DIR = Path(__file__).parents[2] / "docs" / "zigzag-sudoku"
SAMPLES = ["zigzag-sudoku-board-1", "zigzag-sudoku-board-2", "zigzag-sudoku-board-3"]
SIZES = [None, 2000]


@lru_cache(maxsize=None)
def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _expected(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_reads_the_walls(name, size):
    board = ZigzagSudokuParser()._parse_image(_image(name, size))
    assert board.edges.model_dump() == _expected(name)["edges"]
    # Without OCR every given reads empty.
    assert board.hints == [[0] * 9 for _ in range(9)]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_grid_is_even_from_border_to_border(name, size):
    geom = detect_zigzag_sudoku_grid(_image(name, size))
    for lines in (geom.h_lines, geom.v_lines):
        steps = np.diff(lines)
        assert steps.max() - steps.min() <= 0.06 * steps.mean(), lines


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_given_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).hints == _expected(name)["hints"], name


@lru_cache(maxsize=1)
def _easyocr_parser() -> ZigzagSudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return ZigzagSudokuParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = _expected(name)
    validate_canon("zigzag-sudoku", canon)
    assert ZigzagSudokuParser().validate(PuzzleData(puzzle_type="zigzag-sudoku", grid=canon))
