"""Tests for the chain sudoku parser.

The board is the unequal sudoku layout (separate squares, no grid lines), found
by the shared square-lattice detector; the links are read geometrically, so the
lattice and every link are deterministic and pinned exactly against the
hand-checked canons in ``docs/chain-sudoku/`` (each proves unique in the solver).
Givens need EasyOCR and are left out here (no OCR backend: every hint reads 0).
Boards 1-3 hold black and grey links, board 4 all three styles, with white links
crossing black ones; its photo is of a curved page with the previous board's
last row at the top.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.chain_sudoku.parser import ChainSudokuParser, classify_profile
from puzzle_parsers.models import PuzzleData

DOCS_DIR = Path(__file__).parents[2] / "docs" / "chain-sudoku"
SAMPLES = [f"chain-sudoku-board-{i}" for i in (1, 2, 3, 4)]


def _expected(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


@pytest.mark.parametrize("name", SAMPLES)
def test_links_match_canon(name):
    board = ChainSudokuParser().parse_file(DOCS_DIR / f"{name}.jpg")
    expected = _expected(name)
    assert board.links.model_dump() == expected["links"]
    n = len(expected["hints"])
    assert board.hints == [[0] * n for _ in range(n)]
    assert ChainSudokuParser().validate(PuzzleData(puzzle_type="chain-sudoku", grid=board.canon()))


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("width", [1080, None])
def test_links_survive_downscale(name, width):
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    if width is None:  # Android upload size: 2000px on the long side
        width = image.shape[1] * 2000 // max(image.shape[:2])
    small = cv2.resize(
        image, (width, image.shape[0] * width // image.shape[1]), interpolation=cv2.INTER_AREA
    )
    board = ChainSudokuParser()._parse_image(small)
    assert board.links.model_dump() == _expected(name)["links"]


def test_board_4_has_all_three_styles():
    links = _expected("chain-sudoku-board-4")["links"]
    styles = {v for grid in links.values() for row in grid for v in row}
    assert styles == {0, 1, 2, 3}


def _bar(fill: float, width: int = 24, edge: int = 4, size: int = 60) -> np.ndarray:
    """A synthetic profile: paper, an outlined bar of ``width`` with ``fill`` inside."""
    p = np.zeros(size)
    lo = (size - width) // 2
    p[lo:lo + width] = fill
    p[lo:lo + edge] = 1.0
    p[lo + width - edge:lo + width] = 1.0
    return p


def test_classify_profile():
    assert classify_profile(np.zeros(60), 150) == 0
    assert classify_profile(_bar(1.0, width=16), 150) == 1
    assert classify_profile(_bar(0.3), 150) == 2
    assert classify_profile(_bar(0.0), 150) == 3


def test_validate_rejects_wrong_shapes():
    good = _expected("chain-sudoku-board-1")
    parser = ChainSudokuParser()
    assert parser.validate(PuzzleData(puzzle_type="chain-sudoku", grid=good))
    bad = json.loads(json.dumps(good))
    bad["links"]["dr"] = bad["links"]["dr"][:-1]
    assert not parser.validate(PuzzleData(puzzle_type="chain-sudoku", grid=bad))
    bad = json.loads(json.dumps(good))
    bad["links"]["h"][0][0] = 4
    assert not parser.validate(PuzzleData(puzzle_type="chain-sudoku", grid=bad))
