"""Tests for the arrow sudoku parser.

Grid and arrows are deterministic and pinned on the real samples in
``docs/arrow-sudoku/`` at full size and the Android upload size (2000px long side). A
live test (skipped without EasyOCR) reads every given; rings and lines must read empty.
No sample has a given on an arrow, so digits are pasted onto arrow cells to test that.
Each pinned canon has a unique solution (checked in ``player/solver``).
"""
from __future__ import annotations

import json
from functools import cache, lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.arrow_sudoku.arrows import find_arrows
from puzzle_parsers.arrow_sudoku.grid_detector import detect_arrow_sudoku_grid
from puzzle_parsers.arrow_sudoku.parser import ArrowSudokuParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "arrow-sudoku"
SAMPLES = ["arrow-sudoku-board-1", "arrow-sudoku-board-2", "arrow-sudoku-board-3"]
SIZES = [None, 2000]
# Also well below the upload size: specks of an erased arrow once read as digits there.
OCR_SIZES = [None, 2000, 1400]


@cache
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
def test_reads_the_board_and_every_arrow(name, size):
    board = ArrowSudokuParser()._parse_image(_image(name, size))
    # Without OCR every given reads empty.
    assert board.hints == [[0] * 9 for _ in range(9)]
    assert board.arrows == _expected(name)["arrows"]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("degrees", [-2, 2])
def test_reads_arrows_on_a_tilted_and_smaller_photo(name, degrees):
    image = _image(name, 1400)
    h, w = image.shape[:2]
    turn = cv2.getRotationMatrix2D((w / 2, h / 2), degrees, 0.95)
    tilted = cv2.warpAffine(image, turn, (w, h), borderValue=(255, 255, 255))
    assert ArrowSudokuParser()._parse_image(tilted).arrows == _expected(name)["arrows"]


@pytest.mark.parametrize("size", OCR_SIZES)
def test_reads_every_given_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).model_dump() == _expected(name), name


def test_reads_givens_printed_on_an_arrow():
    pytest.importorskip("easyocr")
    name = "arrow-sudoku-board-1"
    image = _image(name, None).copy()
    expected = _expected(name)
    geom = detect_arrow_sudoku_grid(image)
    # Work on the warped board: it is itself a valid board image, framed in white.
    board = cv2.copyMakeBorder(geom.warped, 80, 80, 80, 80, cv2.BORDER_CONSTANT, value=(255, 255, 255))

    def box(r, c):
        x, y = geom.point(2 * r + 1, 2 * c + 1)
        half = int(0.4 * min(geom.cell_h, geom.cell_w))
        return slice(int(y) - half + 80, int(y) + half + 80), slice(int(x) - half + 80, int(x) + half + 80)

    # A circle, a straight run and two bends, from printed digits. (Not a head: it covers
    # part of the digit, which is left to the admin's review.)
    pastes = {(3, 6): (0, 3), (3, 7): (4, 7), (3, 8): (5, 4), (7, 3): (1, 7)}
    for (r, c), (sr, sc) in pastes.items():
        board[box(r, c)] = np.minimum(board[box(r, c)], board[box(sr, sc)])
        expected["hints"][r][c] = expected["hints"][sr][sc]
    assert _easyocr_parser()._parse_image(board).model_dump() == expected


@lru_cache(maxsize=1)
def _easyocr_parser() -> ArrowSudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return ArrowSudokuParser(ocr_backend=EasyOcrBackend())


def test_a_line_with_no_head_is_dropped():
    # Paint over board 1's first arrowhead (R5C9), which leaves the line ending at a bend.
    geom = detect_arrow_sudoku_grid(_image("arrow-sudoku-board-1", None))
    x, y = geom.point(2 * 4 + 1, 2 * 8 + 1)
    half = int(0.42 * geom.cell_w)
    cv2.rectangle(geom.warped_gray, (int(x) - half, int(y) - half), (int(x) + half, int(y) + half), 255, -1)
    assert [list(map(list, a)) for a in find_arrows(geom)] == _expected("arrow-sudoku-board-1")["arrows"][1:]


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = _expected(name)
    validate_canon("arrow-sudoku", canon)
    parser = ArrowSudokuParser()
    assert parser.validate(PuzzleData(puzzle_type="arrow-sudoku", grid=canon))
    canon["arrows"][0].append(canon["arrows"][0][0])
    assert not parser.validate(PuzzleData(puzzle_type="arrow-sudoku", grid=canon))
