"""Tests for the Block Kakuro parser (type 62).

The P.Creation black-triangle kakuro print plus thick-outlined blocks, each
with its sum in its bottom-right cell. The four magazine photos in
``docs/block-kakuro/`` are pinned at full size and the Android upload size
(2000px long side, bilinear): every cell's type and every block must match the
hand-checked ``<sample>.canon.json``. The clue numbers come from Gemini and
are stubbed out here; block sums are read with EasyOCR (skipped without it).
Each canon has exactly one solution (the solver's block-kakuro plugin), which
also checks the transcription: without the blocks Q122 and Q124 have two.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.block_kakuro.parser import BlockKakuroParser
from puzzle_parsers.kakuro import parser as kakuro_parser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "block-kakuro"
SAMPLES = ["block-kakuro-q122", "block-kakuro-q124", "block-kakuro-q128", "block-kakuro-q130"]
SIZES = [None, 2000]


def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_LINEAR)
    return image


def _canon(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


def _types(cells: list[list[dict]]) -> list[str]:
    return ["".join("#" if c["type"] == "clue" else "." for c in row) for row in cells]


def _blocks(blocks: list[dict]) -> list[tuple[int, int, int, int, int]]:
    return sorted((b["top"], b["left"], b["rows"], b["cols"], b["sum"]) for b in blocks)


@lru_cache(maxsize=1)
def _easyocr_parser() -> BlockKakuroParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return BlockKakuroParser(recognizer=object(), ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_the_clue_cells_and_blocks(monkeypatch, name, size):
    pytest.importorskip("easyocr")
    monkeypatch.setattr(
        kakuro_parser, "classify_cells",
        lambda recognizer, crops, targets: [[None] * len(crops[0]) for _ in crops],
    )
    got = _easyocr_parser()._parse_image(_image(name, size)).model_dump(exclude_none=True)
    want = _canon(name)
    assert _types(got["cells"]) == _types(want["cells"])
    assert _blocks(got["blocks"]) == _blocks(want["blocks"])


@pytest.mark.parametrize("name", [*SAMPLES, "block-kakuro-example"])
def test_sample_canons_are_valid(name):
    canon = _canon(name)
    validate_canon("block-kakuro", canon)
    assert BlockKakuroParser(recognizer=object()).validate(PuzzleData(puzzle_type="block-kakuro", grid=canon))


def test_validate_rejects_a_block_off_the_grid_or_over_a_clue():
    canon = _canon("block-kakuro-example")
    parser = BlockKakuroParser(recognizer=object())

    def ok(blocks):
        return parser.validate(PuzzleData(puzzle_type="block-kakuro", grid={**canon, "blocks": blocks}))

    assert ok([{"top": 2, "left": 2, "rows": 2, "cols": 2, "sum": 30}])
    assert not ok([{"top": 4, "left": 4, "rows": 2, "cols": 1, "sum": 10}])  # off the grid
    assert not ok([{"top": 0, "left": 0, "rows": 2, "cols": 2, "sum": 10}])  # over clue cells
