"""Tests for the Yajisan-Kazusan parser.

Grid geometry is pinned on the sample photos in ``docs/yajisan-kazusan/`` at full size, the
Android upload size (2000px long side) and 1200px; every photo also shows parts of
neighbouring boards. Clues come from Gemini, so ``classify_cells`` is replaced by a spy that
returns the hand-checked canon's clue per cell and checks that exactly the clue cells have
ink. Each canon was solved with CP-SAT and has a unique solution (``*.solution.json``).
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers import cell_classify
from puzzle_parsers.cell_classify import DirectedInteger, Empty, Integer
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import CellRecognizer
from puzzle_parsers.validate import validate_canon
from puzzle_parsers.yajisan_kazusan import parser as yp
from puzzle_parsers.yajisan_kazusan.parser import YajisanKazusanParser

DOCS_DIR = Path(__file__).parents[2] / "docs" / "yajisan-kazusan"
SAMPLES = ["board-yajisan-kazusan-1", "board-yajisan-kazusan-2", "board-yajisan-kazusan-3"]


class _NoRecognizer(CellRecognizer):
    def recognize(self, cells, prompt, *, max_cells_per_batch=200):  # pragma: no cover
        raise AssertionError("the spy replaces classify_cells")

    def recognize_full_image(self, *args, **kwargs):  # pragma: no cover
        raise AssertionError("not used")

    @property
    def supports_full_image(self) -> bool:
        return False


def _image(name: str, long_side: int | None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _expected(name: str) -> list[list[dict | None]]:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())["cells"]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", [None, 2000, 1200])
def test_finds_the_board_and_its_clue_cells(name, size, monkeypatch):
    expected = _expected(name)

    def spy(recognizer, crops, targets):
        assert (len(crops), len(crops[0])) == (len(expected), len(expected[0]))
        inked = [[cell_classify._is_cell_non_empty(crop) for crop in row] for row in crops]
        assert inked == [[v is not None for v in row] for row in expected]
        return [[Empty() if v is None else DirectedInteger(value=v["num"], direction=v["dir"]) for v in row] for row in expected]

    monkeypatch.setattr(yp, "classify_cells", spy)
    board = YajisanKazusanParser(recognizer=_NoRecognizer())._parse_image(_image(name, size))
    assert board.model_dump()["cells"] == expected


def test_a_number_without_a_read_arrow_is_kept(monkeypatch):
    reads = [DirectedInteger(value=0, direction="sideways"), Integer(value=3), DirectedInteger(value=2, direction="up")]
    monkeypatch.setattr(
        yp, "classify_cells",
        lambda rec, crops, targets: [[reads[c] if c < 3 else Empty() for c in range(len(row))] for row in crops],
    )
    cells = YajisanKazusanParser(recognizer=_NoRecognizer())._parse_image(_image(SAMPLES[0], 1200)).model_dump()["cells"]
    assert cells[0][:4] == [{"dir": "right", "num": 0}, {"dir": "right", "num": 3}, {"dir": "up", "num": 2}, None]


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    canon = json.loads((DOCS_DIR / f"{name}.canon.json").read_text())
    validate_canon("yajisan-kazusan", canon)
    assert YajisanKazusanParser(recognizer=_NoRecognizer()).validate(PuzzleData(puzzle_type="yajisan-kazusan", grid=canon))


def test_validate_rejects_no_clues_ragged_bad_values_or_wrong_type():
    parser = YajisanKazusanParser(recognizer=_NoRecognizer())
    clue = {"dir": "left", "num": 0}
    ok = {"cells": [[None, clue], [None, None]]}
    assert parser.validate(PuzzleData(puzzle_type="yajisan-kazusan", grid=ok))
    bad = [[[None, None], [None, None]], [[None, clue], [None]], [[None, {"dir": "left", "num": -1}], [None, None]],
           [[None, {"dir": "sideways", "num": 1}], [None, None]]]
    for cells in bad:
        assert not parser.validate(PuzzleData(puzzle_type="yajisan-kazusan", grid={"cells": cells}))
    assert not parser.validate(PuzzleData(puzzle_type="yajilin", grid=ok))
