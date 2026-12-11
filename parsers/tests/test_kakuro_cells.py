"""Kakuro clue cells in both print styles, without reading their numbers.

Triangle style (P.Creation): a clue cell with a number in each half has no
black triangle and is about as bright as a plain cell, as is a block kakuro
cell holding a block's sum in its corner; only the diagonal line tells them
apart. The style also decides how a clue crop is prepared for the reader:
disc-style crops are inverted, triangle-style crops keep their dark digits and
lose their black triangles.
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
import pytest

import puzzle_parsers.kakuro.parser as kakuro_parser
from puzzle_parsers.kakuro.parser import KakuroParser

DOCS_DIR = Path(__file__).parents[2] / "docs" / "kakuro"
ANDROID_LONG_SIDE = 2000

# Clue cells per row, counted on the printed boards.
TRIANGLE_Q109 = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [0, 3, 6],
    [0, 3, 6],
    [0, 5],
    [0, 1, 2, 8, 9],
    [0, 4],
    [0, 3, 7],
    [0, 1, 2, 5, 8, 9],
    [0, 4],
    [0, 4, 7],
]
BLOCK_Q124 = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [0, 5],
    [0, 5],
    [0, 1, 4, 8, 9],
    [0, 7],
    [0, 5],
    [0, 3, 9],
    [0, 1, 2, 6],
    [0, 7],
    [0, 4, 7],
]


def _parse_without_reading(monkeypatch, img):
    """Parse with the number reader replaced: returns the board and the crops it got."""
    sent = {}

    def fake_classify(recognizer, crops, targets):
        sent["crops"] = crops
        return [[None] * len(crops[0]) for _ in crops]

    monkeypatch.setattr(kakuro_parser, "classify_cells", fake_classify)
    board = KakuroParser(recognizer=object())._parse_image(img)
    return board, sent["crops"]


def _load(name, android):
    img = cv2.imread(str(DOCS_DIR / name))
    if android:
        scale = ANDROID_LONG_SIDE / max(img.shape[:2])
        if scale < 1:
            img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_LINEAR)
    return img


@pytest.mark.parametrize(
    "name, expected",
    [("board-kakuro-triangle.jpg", TRIANGLE_Q109), ("../block-kakuro/block-kakuro-q124.jpg", BLOCK_Q124)],
)
@pytest.mark.parametrize("android", [False, True])
def test_triangle_style_clue_cells(monkeypatch, name, expected, android):
    board, crops = _parse_without_reading(monkeypatch, _load(name, android))
    found = [[c for c, cell in enumerate(row) if cell.type == "clue"] for row in board.cells]
    assert found == expected
    # Dark digits on light paper: a sent crop is mostly white, never inverted.
    for r, cols in enumerate(expected):
        for c in cols:
            assert np.median(crops[r][c]) > 200


def test_triangle_style_dense_board(monkeypatch):
    board, crops = _parse_without_reading(monkeypatch, _load("board-kakuro-triangle-big.jpg", False))
    assert (len(board.cells), len(board.cells[0])) == (28, 24)
    assert sum(cell.type == "clue" for row in board.cells for cell in row) == 249


@pytest.mark.parametrize("name", ["board-kakuro.png", "board-kakuro-medium.png"])
def test_disc_style_crops_stay_inverted(monkeypatch, name):
    img = cv2.imread(str(DOCS_DIR / name))
    board, crops = _parse_without_reading(monkeypatch, img)
    clue = [(r, c) for r, row in enumerate(board.cells) for c, cell in enumerate(row) if cell.type == "clue"]
    # Inverted grey shading: the median sent crop is dark-ish, not paper white.
    assert np.median([np.median(crops[r][c]) for r, c in clue]) < 200
