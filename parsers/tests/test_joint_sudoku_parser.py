"""Tests for the joint sudoku parser.

The board is found by the unequal sudoku square-lattice detector (separate
squares, no grid lines) and the joints are read geometrically, so geometry and
joints are deterministic and pinned exactly against the hand-checked canons in
``docs/joint-sudoku/``, at full size and the Android upload size (2000px long
side). The photos show the question badge and the "Check!" circles above the
board and the next question's header (board 1), which guards that the detector
picks the main board. A live test (skipped without EasyOCR) reads every given
and must match exactly; both canons have a unique solution (checked in
``player/solver``'s joint-sudoku tests).
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.joint_sudoku.parser import JointSudokuParser, joint_cover
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "joint-sudoku"
SAMPLES = ["joint-sudoku-board-1", "joint-sudoku-board-2"]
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
def test_joints_match_canon(name, size):
    board = JointSudokuParser()._parse_image(_image(name, size))
    expected = _expected(name)
    assert board.right == expected["right"]
    assert board.down == expected["down"]
    # Without OCR every given reads empty.
    assert board.hints == [[0] * 7 for _ in range(7)]


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_given_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).hints == _expected(name)["hints"], name


@lru_cache(maxsize=1)
def _easyocr_parser() -> JointSudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return JointSudokuParser(ocr_backend=EasyOcrBackend())


def test_joint_cover_measures_the_bar_along_the_gap():
    bar = np.zeros((20, 30), np.uint8)
    bar[8:12, :] = 255
    assert joint_cover(bar, horizontal=True) == 1.0
    assert joint_cover(bar.T, horizontal=False) == 1.0
    assert joint_cover(np.zeros((20, 30), np.uint8), horizontal=True) == 0.0
    speck = np.zeros((20, 30), np.uint8)
    speck[9:11, 14:17] = 255
    assert joint_cover(speck, horizontal=True) < 0.2


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = _expected(name)
    validate_canon("joint-sudoku", canon)
    assert JointSudokuParser().validate(PuzzleData(puzzle_type="joint-sudoku", grid=canon))
