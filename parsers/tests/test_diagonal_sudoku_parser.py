"""Tests for the diagonal sudoku parser.

Grid geometry is deterministic and pinned on the real sample photos in
``docs/diagonal-sudoku/`` at full size and the Android upload size (2000px
long side). The photos show page text, a neighbouring page's board edge
(board 2), a cut-off row of the previous board (board 3) and the next
question's header (board 1), which guards that the detector picks the main
board. A live test (skipped without EasyOCR) reads every given and must match
the hand-checked ``<sample>.canon.json`` exactly; each pinned canon has a
unique solution (checked in ``player/solver``'s diagonal-sudoku tests).

The dotted diagonals cross 17 cells as rows of small grey squares. They read
as digits until the shared OCR required a clue glyph to stand at least
``_GLYPH_MIN_CROP_HEIGHT`` of the crop: every empty diagonal cell must stay
empty.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.diagonal_sudoku.grid_detector import detect_diagonal_sudoku_grid
from puzzle_parsers.diagonal_sudoku.parser import DiagonalSudokuParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "diagonal-sudoku"
SAMPLES = ["diagonal-sudoku-board-1", "diagonal-sudoku-board-2", "diagonal-sudoku-board-3"]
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
def test_finds_the_9x9_board(name, size):
    board = DiagonalSudokuParser()._parse_image(_image(name, size))
    # Without OCR every given reads empty.
    assert board.hints == [[0] * 9 for _ in range(9)]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_grid_is_even_from_border_to_border(name, size):
    # The lattice follows the printed lines, so it spans the board with no row or
    # column lost or doubled. The photos' cells really differ by up to ~8% of a step
    # (page curve, and lines found on the thick box lines' centres), and on board 3,
    # whose flatten trace finds the thick border at its inner edge, the last column
    # comes out ~5% narrow; so the bound is looser than a flat scan's.
    geom = detect_diagonal_sudoku_grid(_image(name, size))
    for lines in (geom.h_lines, geom.v_lines):
        steps = np.diff(lines)
        assert steps.max() - steps.min() <= 0.11 * steps.mean(), lines


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_given_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).hints == _expected(name)["hints"], name


@lru_cache(maxsize=1)
def _easyocr_parser() -> DiagonalSudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return DiagonalSudokuParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = _expected(name)
    validate_canon("diagonal-sudoku", canon)
    assert DiagonalSudokuParser().validate(PuzzleData(puzzle_type="diagonal-sudoku", grid=canon))
