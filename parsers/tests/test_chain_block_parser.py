"""Tests for the Chain Block parser.

Grid geometry and the black clue cells are deterministic and pinned on the real
sample photos in ``docs/chain-block/`` at full size and the Android upload size
(2000px long side); every photo also shows cut-off columns of the neighbouring
boards. A live test (skipped without EasyOCR) reads every clue, ``?`` included,
and must match the hand-checked ``<sample>.canon.json`` exactly: each pinned canon
has a unique solution (``<sample>.solution.json``).
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.chain_block.grid_detector import detect_chain_block_grid
from puzzle_parsers.chain_block.parser import QUESTION, ChainBlockParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import _is_question_mark
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "chain-block"
SAMPLES = ["board-chain-block-1", "board-chain-block-2", "board-chain-block-3"]
SIZES = [None, 2000]


def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _expected(name: str) -> list[list[int]]:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())["cells"]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_the_grid_and_clue_cells(name, size):
    # Without OCR every black cell reads as '?', so the clue positions are pinned.
    got = ChainBlockParser()._parse_image(_image(name, size)).cells
    want = _expected(name)
    assert (len(got), len(got[0])) == (10, 10)
    assert [[v != 0 for v in row] for row in got] == [[v != 0 for v in row] for row in want]
    assert all(v in (0, QUESTION) for row in got for v in row)


@pytest.mark.parametrize("name", ["board-chain-block-2", "board-chain-block-3"])
def test_question_marks_are_told_from_digits_by_shape(name):
    image = _image(name, None)
    geom = detect_chain_block_grid(image)
    gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)
    h, v = geom.h_lines, geom.v_lines
    for r, row in enumerate(_expected(name)):
        for c, clue in enumerate(row):
            if clue == 0:
                continue
            crop = cv2.bitwise_not(crop_cell(gray, h[r], h[r + 1], v[c], v[c + 1], margin=(0.06, 0.10)))
            assert _is_question_mark(crop) == (clue == QUESTION), (r, c, clue)


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_clue_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).cells == _expected(name), name


@lru_cache(maxsize=1)
def _easyocr_parser() -> ChainBlockParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return ChainBlockParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = json.loads((DOCS_DIR / f"{name}.canon.json").read_text())
    validate_canon("chain-block", canon)
    assert ChainBlockParser().validate(PuzzleData(puzzle_type="chain-block", grid=canon))


def test_validate_rejects_no_clues_ragged_bad_values_or_wrong_type():
    parser = ChainBlockParser()
    ok = {"cells": [[2, 0], [0, -1]]}
    assert parser.validate(PuzzleData(puzzle_type="chain-block", grid=ok))
    assert not parser.validate(PuzzleData(puzzle_type="chain-block", grid={"cells": [[0, 0], [0, 0]]}))
    assert not parser.validate(PuzzleData(puzzle_type="chain-block", grid={"cells": [[1, 2], [3]]}))
    assert not parser.validate(PuzzleData(puzzle_type="chain-block", grid={"cells": [[-2, 0], [0, 1]]}))
    assert not parser.validate(PuzzleData(puzzle_type="corner-chain", grid=ok))
