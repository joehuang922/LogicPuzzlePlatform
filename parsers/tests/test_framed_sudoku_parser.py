"""Tests for the framed sudoku parser.

Grid geometry and the cage walls (dashed outlines inside the cells) are
deterministic and pinned on the seven sample photos in ``docs/framed-sudoku/``
at full size and the Android upload size (2000px long side). Board 5's
bottom-left cage outlines once pulled the shared page flattening onto them and
bent a flat board (see ``flatten._CHAIN_SPAN_CELLS``).

A live test (skipped without EasyOCR) reads every given, which must match the
hand-checked ``<sample>.canon.json`` exactly, and every cage sum, which must
match except for the few pinned in ``_SUM_MISREADS``: a sum the print sets
against the thick border, clipped by the warp (6 read as 5, 8 as 3),
or one fused with the given beneath it (19 read as 10). Every such board's sums
then miss the 405 a full board's cages add up to, which the editor flags.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.framed_sudoku.grid_detector import detect_framed_sudoku_grid
from puzzle_parsers.framed_sudoku.parser import FramedSudokuParser, _cage_heads
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "framed-sudoku"
SAMPLES = [f"framed-sudoku-board-{i}" for i in range(1, 8)]
SIZES = [None, 2000]

# (sample, size) -> {(row, col): sum read}, where it differs from the canon.
_SUM_MISREADS: dict[tuple[str, int | None], dict[tuple[int, int], int]] = {
    ("framed-sudoku-board-1", None): {(7, 0): 5},
    ("framed-sudoku-board-1", 2000): {(7, 0): 5},
    ("framed-sudoku-board-2", 2000): {(2, 0): 3},
    ("framed-sudoku-board-4", None): {(5, 2): 10},
    ("framed-sudoku-board-4", 2000): {(5, 2): 10},
}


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
def test_reads_the_cage_walls(name, size):
    board = FramedSudokuParser()._parse_image(_image(name, size))
    assert board.edges.model_dump() == _expected(name)["edges"]
    # Without OCR every given and sum reads empty.
    assert board.hints == [[0] * 9 for _ in range(9)]
    assert board.sums == [[0] * 9 for _ in range(9)]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_grid_is_even_from_border_to_border(name, size):
    # The thick border's inner edge is the warp's edge, so the outer cells come out
    # ~0.93 of the others; inside, the steps alternate a little around the thick box
    # lines (up to 8%).
    geom = detect_framed_sudoku_grid(_image(name, size))
    for lines in (geom.h_lines, geom.v_lines):
        steps = np.diff(lines)
        inner = steps[1:-1]
        assert inner.max() - inner.min() <= 0.09 * inner.mean(), lines
        assert all(0.88 * inner.mean() <= s <= 1.05 * inner.mean() for s in (steps[0], steps[-1])), lines


@pytest.mark.parametrize("name", SAMPLES)
def test_sums_sit_on_the_cage_heads(name):
    canon = _expected(name)
    heads = _cage_heads(canon["edges"]["h"], canon["edges"]["v"])
    assert {(r, c) for r in range(9) for c in range(9) if canon["sums"][r][c]} == heads
    assert sum(map(sum, canon["sums"])) == 405


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_given_and_sum_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        board = parser._parse_image(_image(name, size))
        canon = _expected(name)
        assert board.hints == canon["hints"], name
        want = [row[:] for row in canon["sums"]]
        misreads = _SUM_MISREADS.get((name, size), {})
        for (r, c), v in misreads.items():
            want[r][c] = v
        assert board.sums == want, name
        if misreads:
            assert sum(map(sum, board.sums)) != 405, name


@lru_cache(maxsize=1)
def _easyocr_parser() -> FramedSudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return FramedSudokuParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = _expected(name)
    validate_canon("framed-sudoku", canon)
    assert FramedSudokuParser().validate(PuzzleData(puzzle_type="framed-sudoku", grid=canon))
