"""Tests for the calc sudoku parser.

The board is found by the unequal sudoku square-lattice detector (separate
squares, no grid lines; board 2 has three squares whose top outline fades into
the gap shading, filled from their row and column). Each gap is classified
geometrically as a chevron (with its direction), a number (with or without a
minus sign) or nothing, so the signs and which gaps hold sums and differences
are deterministic and pinned exactly against the hand-checked canons in
``docs/calc-sudoku/``, at full size and the Android upload size (2000px long
side). A live test (skipped without EasyOCR) reads every given and number and
must match exactly. Both canons have a unique solution (checked in
``player/solver``'s calc-sudoku tests).
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.calc_sudoku.parser import CalcSudokuParser, chevron_fit, gap_readings
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "calc-sudoku"
SAMPLES = ["calc-sudoku-board-1", "calc-sudoku-board-2"]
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
def test_signs_match_canon(name, size):
    board = CalcSudokuParser()._parse_image(_image(name, size))
    expected = _expected(name)
    assert board.right == expected["right"]
    assert board.down == expected["down"]
    assert board.canon().get("boxes", True)
    # Without OCR every given and number reads empty.
    assert board.hints == [[0] * 9 for _ in range(9)]
    assert all(v == 0 for row in (board.right_num or []) + (board.down_num or []) for v in row)


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_every_number_and_minus_sign(name, size):
    expected = _expected(name)
    for (kind, r, c), reading in gap_readings(_image(name, size)).items():
        num = expected["right_num" if kind == "r" else "down_num"][r][c]
        assert reading.number == (num != 0), (kind, r, c)
        assert reading.negative == (num < 0), (kind, r, c)


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_given_and_number_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).canon() == _expected(name), name


@lru_cache(maxsize=1)
def _easyocr_parser() -> CalcSudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return CalcSudokuParser(ocr_backend=EasyOcrBackend())


def test_chevron_fit_tells_a_chevron_from_a_digit():
    chevron = np.zeros((48, 44), np.uint8)
    cv2.polylines(chevron, [np.array([[2, 2], [41, 24], [2, 45]], np.int32)], False, 1, thickness=6)
    assert chevron_fit(chevron.astype(bool)) > 0.7
    digit = np.zeros((48, 44), np.uint8)
    cv2.putText(digit, "8", (8, 40), cv2.FONT_HERSHEY_SIMPLEX, 1.4, 1, 5)
    assert chevron_fit(digit.astype(bool)) < 0.5


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = _expected(name)
    validate_canon("calc-sudoku", canon)
    assert CalcSudokuParser().validate(PuzzleData(puzzle_type="calc-sudoku", grid=canon))
