"""Tests for the Nikuzuke parser.

The grid and the skeletons are deterministic and pinned on the two puzzle photos
in ``docs/nikuzuke/`` at full size and the Android upload size (2000px long
side); each photo also shows other boards (the example, its answer, cut-off
neighbours). A live test (skipped without EasyOCR) reads every clue, with
skeletons running over some digits, and must match the hand-checked
``<sample>.canon.json`` exactly: each pinned canon has a unique solution
(``<sample>.solution.json``). ``example.canon.json`` is a rules sample only:
its photo is a page of small boards, not one to parse.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.models import PuzzleData
from puzzle_parsers.nikuzuke.parser import NikuzukeParser, segments_to_paths
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "nikuzuke"
SAMPLES = ["board-nikuzuke-1", "board-nikuzuke-2"]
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


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_the_grid_and_skeletons(name, size):
    got = NikuzukeParser()._parse_image(_image(name, size))
    assert (len(got.cells), len(got.cells[0])) == (8, 8)
    assert got.skeletons == _canon(name)["skeletons"]


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_clue_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).cells == _canon(name)["cells"], name


@lru_cache(maxsize=1)
def _easyocr_parser() -> NikuzukeParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return NikuzukeParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", [*SAMPLES, "example"])
def test_sample_canons_are_valid(name):
    canon = _canon(name)
    validate_canon("nikuzuke", canon)
    assert NikuzukeParser().validate(PuzzleData(puzzle_type="nikuzuke", grid=canon))


def test_paths_are_the_editors_normal_form():
    # Same walk as segmentsToPaths in nikuzukeRules.ts (see its tests).
    assert segments_to_paths([((0, 0), (0, 1)), ((0, 1), (0, 2)), ((0, 1), (1, 1))]) == [
        [[0, 0], [0, 1], [0, 2]],
        [[0, 1], [1, 1]],
    ]
    assert segments_to_paths([((1, 0), (0, 1)), ((1, 1), (1, 0))]) == [[[0, 1], [1, 0], [1, 1]]]


def test_validate_rejects_no_clues_bad_steps_or_wrong_type():
    parser = NikuzukeParser()
    ok = {"cells": [[2, 0], [0, 2]], "skeletons": [[[0, 0], [0, 1]]]}
    assert parser.validate(PuzzleData(puzzle_type="nikuzuke", grid=ok))
    assert not parser.validate(PuzzleData(puzzle_type="nikuzuke", grid={**ok, "cells": [[0, 0], [0, 0]]}))
    assert not parser.validate(PuzzleData(puzzle_type="nikuzuke", grid={**ok, "skeletons": [[[0, 0], [0, 0]]]}))
    assert not parser.validate(PuzzleData(puzzle_type="nikuzuke", grid={**ok, "skeletons": [[[0, 0], [2, 1]]]}))
    assert not parser.validate(PuzzleData(puzzle_type="nikuzuke", grid={**ok, "skeletons": [[[0, 0]]]}))
    assert not parser.validate(PuzzleData(puzzle_type="chain-block", grid=ok))
