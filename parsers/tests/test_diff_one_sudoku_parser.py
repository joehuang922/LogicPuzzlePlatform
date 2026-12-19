"""Tests for the diff-1 sudoku parser (一差ナンプレ).

Grid geometry and the double lines are deterministic and pinned on the real
sample photos in ``docs/diff-1-sudoku/`` at full size and the Android upload
size (2000px long side), plus 1080 and 800px wide for the double lines. The
photos show page text, the previous board's bottom rows (board 3),
neighbouring boards cut off at the page edge (boards 3, 4) and the next
question's header, which guards that the detector picks the main board. A live
test (skipped without EasyOCR) reads every given and must match the
hand-checked ``<sample>.canon.json`` exactly; each pinned canon has a unique
solution (checked in ``player/solver``'s diff-one-sudoku tests).

A double line is a white slot outlined in ink, on thin cell edges and thick
box lines alike; a plain edge is one dark run. Digits must not read as an
outline: they stand further from the edge than the test looks.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.diff_one_sudoku.grid_detector import detect_diff_one_sudoku_grid
from puzzle_parsers.diff_one_sudoku.parser import DiffOneSudokuParser, read_double_lines
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "diff-1-sudoku"
SAMPLES = [f"diff-1-sudoku-board-{i}" for i in (1, 2, 3, 4)]
SIZES = [None, 2000]


@lru_cache(maxsize=None)
def _image(name: str, long_side: int | None = None, width: int | None = None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    s = None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
    elif width is not None:
        s = width / image.shape[1]
    if s is not None:
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _expected(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_reads_every_double_line(name, size):
    board = DiffOneSudokuParser()._parse_image(_image(name, size))
    expected = _expected(name)
    # Without OCR every given reads empty.
    assert board.hints == [[0] * 9 for _ in range(9)]
    assert board.right == expected["right"]
    assert board.down == expected["down"]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("width", [1080, 800])
def test_reads_double_lines_on_smaller_photos(name, width):
    board = DiffOneSudokuParser()._parse_image(_image(name, width=width))
    expected = _expected(name)
    assert (board.right, board.down) == (expected["right"], expected["down"])


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_grid_is_even_from_border_to_border(name, size):
    # The lattice follows the printed lines, so it spans the board with no row or
    # column lost or doubled. Cells in the photos really differ: board 2 is a curved
    # page whose box columns come out up to ~12% of a step apart (the thick box lines
    # found at their centres), so the bound is looser than a flat scan's.
    geom = detect_diff_one_sudoku_grid(_image(name, size))
    for lines in (geom.h_lines, geom.v_lines):
        steps = np.diff(lines)
        assert steps.max() - steps.min() <= 0.14 * steps.mean(), lines


def _synthetic(bars: list[tuple[str, int, int]], digit_cells: list[tuple[int, int]]) -> tuple[np.ndarray, BoardGrid]:
    """A clean 9x9 board, 60px cells, thin 2px / thick 5px lines, with double lines
    at ``bars`` and a heavy digit-like block in each of ``digit_cells``."""
    p = 60
    img = np.full((9 * p + 1, 9 * p + 1), 255, np.uint8)
    for i in range(10):
        w = 5 if i % 3 == 0 else 2
        cv2.line(img, (i * p, 0), (i * p, 9 * p), 0, w)
        cv2.line(img, (0, i * p), (9 * p, i * p), 0, w)
    for r, c in digit_cells:
        cv2.rectangle(img, (c * p + 20, r * p + 12), (c * p + 40, r * p + 48), 0, -1)
    for kind, r, c in bars:
        if kind == "right":
            x, y0 = (c + 1) * p, r * p + 6
            cv2.rectangle(img, (x - 5, y0), (x + 5, y0 + 48), 255, -1)
            cv2.rectangle(img, (x - 5, y0), (x + 5, y0 + 48), 0, 1)
        else:
            y, x0 = (r + 1) * p, c * p + 6
            cv2.rectangle(img, (x0, y - 5), (x0 + 48, y + 5), 255, -1)
            cv2.rectangle(img, (x0, y - 5), (x0 + 48, y + 5), 0, 1)
    lines = [i * p for i in range(10)]
    return img, BoardGrid(warped=cv2.cvtColor(img, cv2.COLOR_GRAY2BGR), h_lines=lines, v_lines=lines)


def test_double_lines_on_thin_and_thick_lines_and_digits_stay_plain():
    bars = [("right", 0, 0), ("right", 4, 2), ("down", 2, 5), ("down", 7, 8)]
    img, geom = _synthetic(bars, digit_cells=[(r, c) for r in range(9) for c in range(9)])
    right, down = read_double_lines(img, geom)
    assert {("right", r, c) for r in range(9) for c in range(8) if right[r][c]} | {
        ("down", r, c) for r in range(8) for c in range(9) if down[r][c]
    } == set(bars)


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_given_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).hints == _expected(name)["hints"], name


@lru_cache(maxsize=1)
def _easyocr_parser() -> DiffOneSudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return DiffOneSudokuParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = _expected(name)
    validate_canon("diff-1-sudoku", canon)
    assert DiffOneSudokuParser().validate(PuzzleData(puzzle_type="diff-1-sudoku", grid=canon))
