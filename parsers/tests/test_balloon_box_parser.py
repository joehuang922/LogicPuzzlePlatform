"""Tests for the Balloon Box parser.

The grid and the grey cells are deterministic and pinned on the four puzzle
photos in ``docs/balloon-box/`` at full size and the Android upload size (2000px
long side); each photo also shows parts of neighbouring boards, and one has a
finger's shadow and glare. A live test (skipped without EasyOCR) reads every
number and must match the hand-checked ``<sample>.canon.json`` exactly: each
pinned canon has a unique solution (``<sample>.solution.json``, by CP-SAT), and
the rules example's solution is the printed answer.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.balloon_box.grid_detector import split_dark
from puzzle_parsers.balloon_box.parser import BalloonBoxParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "balloon-box"
SAMPLES = [f"balloon-box-board-{i}" for i in (1, 2, 3, 4)]
SIZES = [None, 2000]


def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _canon(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


def _grey(cells: list[list[int]]) -> list[list[bool]]:
    return [[v == -1 for v in row] for row in cells]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_the_grid_and_grey_cells(name, size):
    got = BalloonBoxParser()._parse_image(_image(name, size))
    assert _grey(got.cells) == _grey(_canon(name)["cells"])


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_number_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).cells == _canon(name)["cells"], name


@lru_cache(maxsize=1)
def _easyocr_parser() -> BalloonBoxParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return BalloonBoxParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", [*SAMPLES, "balloon-box-example"])
def test_sample_canons_are_valid(name):
    canon = _canon(name)
    validate_canon("balloon-box", canon)
    assert BalloonBoxParser().validate(PuzzleData(puzzle_type="balloon-box", grid=canon))
    # The numbers add up to the grey cells (one balloon per number).
    flat = [v for row in canon["cells"] for v in row]
    assert sum(v for v in flat if v > 0) == flat.count(-1)


def test_split_puts_the_cut_in_the_widest_gap():
    # Grey spread wide, whites bunched near paper: the plain midpoint of the cluster
    # means (0.84) would call the 0.86 cell white.
    values = np.array([0.6, 0.65, 0.7, 0.75, 0.8, 0.86, 0.95, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0])
    assert split_dark(values).tolist() == [True] * 6 + [False] * 7
    assert not split_dark(np.array([0.95, 1.0, 1.0])).any()
