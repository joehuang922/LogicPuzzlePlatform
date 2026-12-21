"""Tests for the Number Skeleton (Nansuke) parser.

The block mask is deterministic and pinned against the hand-checked canons in
``docs/number-skeleton/`` at full size and the Android upload size (2000 px).
Each canon's slots match its printed number list length for length, and each
solves to a unique answer (CP-SAT), which is how the canons were checked.

The number list comes from Gemini, so the recognizer is a stub that returns the
canon's numbers; the test covers geometry, which part of the page goes to
Gemini, and how the reply becomes the canon. (Live Gemini read both lists
exactly when the parser was written.)
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest
from PIL import Image

from puzzle_parsers.models import PuzzleData
from puzzle_parsers.number_skeleton.grid_detector import detect_number_skeleton_grid, split_dark
from puzzle_parsers.number_skeleton.models import NumberSkeletonBoard
from puzzle_parsers.number_skeleton.parser import (
    NumberSkeletonParser,
    format_problems,
    numbers_from_response,
    slot_lengths,
)
from puzzle_parsers.recognition import CellRecognizer

DOCS_DIR = Path(__file__).parents[2] / "docs" / "number-skeleton"
SAMPLES = ["number-skeleton-board-1", "number-skeleton-board-2"]
SIZES = [None, 2000]


class _StubRecognizer(CellRecognizer):
    def __init__(self, replies: list[object]) -> None:
        self.replies = list(replies)
        self.images: list[Image.Image] = []

    def recognize_image(self, image: Image.Image, prompt: str) -> object:
        self.images.append(image)
        return self.replies.pop(0) if self.replies else []

    def recognize(self, cells, prompt, *, max_cells_per_batch=200):  # pragma: no cover
        raise AssertionError("not used")

    def recognize_full_image(self, *args, **kwargs):  # pragma: no cover
        raise AssertionError("not used")

    @property
    def supports_full_image(self) -> bool:
        return False


def _canon(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


def _image(name: str, size: int | None):
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if size is not None:
        f = size / max(image.shape[:2])
        image = cv2.resize(image, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    return image


def test_canons_are_well_formed():
    for name in SAMPLES:
        assert format_problems(NumberSkeletonBoard(**_canon(name))) == [], name


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_block_mask_matches_canon(name, size):
    assert detect_number_skeleton_grid(_image(name, size)).cells == _canon(name)["cells"]


@pytest.mark.parametrize("name", SAMPLES)
def test_parse_reads_the_list_left_of_the_board(name):
    canon = _canon(name)
    stub = _StubRecognizer([canon["numbers"]])
    image = _image(name, 2000)
    board = NumberSkeletonParser(recognizer=stub)._parse_image(image)
    assert board.canon() == canon
    # One call, on the page left of the board, about the board's height (the other
    # puzzle's list stays out).
    assert len(stub.images) == 1
    w, h = stub.images[0].size
    assert w < image.shape[1] * 0.6
    assert h < image.shape[0] * 0.85


def test_falls_back_below_the_board_when_left_holds_no_list():
    name = "number-skeleton-board-1"
    canon = _canon(name)
    stub = _StubRecognizer([[], canon["numbers"]])
    board = NumberSkeletonParser(recognizer=stub)._parse_image(_image(name, 2000))
    assert board.numbers == canon["numbers"]
    assert len(stub.images) == 2


def test_numbers_from_response():
    assert numbers_from_response(["15", " 4 02 ", 153, "abc", True, None, "", "0"]) == ["15", "402", "153", "0"]
    assert numbers_from_response({"numbers": ["12"]}) == ["12"]
    assert numbers_from_response("nonsense") == []


def test_split_dark():
    assert split_dark(np.array([230.0, 225, 50, 240, 60])).tolist() == [False, False, True, False, True]
    # No contrast: no blocks.
    assert not split_dark(np.array([230.0, 220, 235])).any()


def test_slot_lengths_and_format_problems():
    cells = [[1, 1, 0], [0, 1, 1], [0, 1, 0]]
    assert slot_lengths(cells) == {2: 2, 3: 1}
    assert format_problems(NumberSkeletonBoard(cells=cells, numbers=["15", "51", "153"])) == []
    assert format_problems(NumberSkeletonBoard(cells=cells, numbers=["1a", "7", "153"])) == [
        'Number 1 "1a" must be digits only',
        'Number 2 "7" is under 2 digits',
        "0 slots of length 1 but 1 numbers of 1 digits",
        "2 slots of length 2 but 1 numbers of 2 digits",
    ]


def test_validate():
    p = NumberSkeletonParser(recognizer=_StubRecognizer([]))
    good = {"cells": [[1, 1], [0, 1]], "numbers": ["12", "25"]}
    assert p.validate(PuzzleData(puzzle_type="number-skeleton", grid=good))
    assert not p.validate(PuzzleData(puzzle_type="number-skeleton", grid={**good, "numbers": ["12"]}))
