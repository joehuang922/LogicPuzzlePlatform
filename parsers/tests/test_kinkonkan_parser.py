"""Tests for the Kinkonkan parser.

Geometry, walls and which slots outside the border hold a clue are deterministic and pinned
against the sample photos in ``docs/kinkonkan/`` at full size, the Android upload size (2000px
long side) and 1200px. The clues come from Gemini, so ``classify_cells`` is replaced by a spy
that reads each non-empty slot from the canon. Each canon was checked against its photo and
solved with CP-SAT, and has a unique solution (``*.solution.json``).
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.cell_classify import Empty, LetteredInteger, LetteredIntegerTarget, _is_cell_non_empty
from puzzle_parsers.kinkonkan import parser as kp
from puzzle_parsers.kinkonkan.grid_detector import SIDES, clue_slots, detect_kinkonkan_grid
from puzzle_parsers.kinkonkan.parser import KinkonkanParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import CellRecognizer
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "kinkonkan"
SAMPLES = ["board-kinkonkan-1", "board-kinkonkan-2", "board-kinkonkan-3"]


class _NoRecognizer(CellRecognizer):
    def recognize(self, cells, prompt, *, max_cells_per_batch=200):  # pragma: no cover
        raise AssertionError("the spy replaces classify_cells")

    def recognize_full_image(self, *args, **kwargs):  # pragma: no cover
        raise AssertionError("not used")

    @property
    def supports_full_image(self) -> bool:
        return False


def _parser() -> KinkonkanParser:
    return KinkonkanParser(recognizer=_NoRecognizer())


def _image(name: str, long_side: int | None = None) -> np.ndarray:
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(image, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    return image


def _canon(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", [None, 2000, 1200])
def test_reads_the_board_with_clue_reads_stubbed(name, size, monkeypatch):
    canon = _canon(name)

    def spy(recognizer, crops, targets):
        out = []
        for side, row in zip(SIDES, crops, strict=True):
            out.append([])
            for i, crop in enumerate(row):
                clue = canon["clues"][side][i] if i < len(canon["clues"][side]) else ""
                assert _is_cell_non_empty(crop) == bool(clue), (side, i)
                out[-1].append(LetteredInteger(clue[0], int(clue[1:])) if clue else Empty())
        return out

    monkeypatch.setattr(kp, "classify_cells", spy)
    assert _parser()._parse_image(_image(name, size)).model_dump() == canon


def test_slots_running_off_the_photo_are_white():
    image = _image("board-kinkonkan-3")
    x0, y0 = detect_kinkonkan_grid(image).quad.min(axis=0).astype(int)
    cut = image[:, x0 - 10 :]
    slots = clue_slots(cut, detect_kinkonkan_grid(cut))
    assert not any(_is_cell_non_empty(crop) for crop in slots["left"])
    assert _is_cell_non_empty(slots["top"][0])


def test_unreadable_clues_are_left_out(monkeypatch):
    reads = [LetteredInteger("", 2), LetteredInteger("A", 100), LetteredInteger("B", 10), Empty()]
    monkeypatch.setattr(kp, "classify_cells", lambda rec, crops, targets: [[reads[i % 4] for i in range(len(row))] for row in crops])
    board = _parser()._parse_image(_image("board-kinkonkan-1"))
    assert board.clues.top == ["", "", "B10", ""] * 2


def test_target_keeps_one_capital_letter():
    parse = LetteredIntegerTarget().parse
    assert parse({"letter": "b", "value": "2"}) == LetteredInteger("B", 2)
    assert parse({"letter": "8", "value": 1}).letter == ""
    assert parse({"letter": "AB", "value": 1}).letter == ""


@pytest.mark.parametrize("name", SAMPLES)
def test_sample_canons_are_valid(name):
    validate_canon("kinkonkan", _canon(name))
    assert _parser().validate(PuzzleData(puzzle_type="kinkonkan", grid=_canon(name)))


def test_validate_rejects_misfit_or_dangling_walls_and_unpaired_clues():
    def valid(h=((0, 1),), v=((1,), (0,)), kind="kinkonkan", **sides):
        clues = {"top": ["A1", ""], "right": ["", "B0"], "bottom": ["", ""], "left": ["A1", "B0"], **sides}
        grid = {"grids": {"h": [list(x) for x in h], "v": [list(x) for x in v]}, "clues": clues}
        return _parser().validate(PuzzleData(puzzle_type=kind, grid=grid))

    assert valid()
    assert not valid(h=((0,),))
    assert not valid(h=((0, 0),))  # ends inside the room
    assert not valid(right=["B0"])
    assert not valid(top=["", ""])  # A without its twin
    assert not valid(top=["A2", ""])  # two numbers
    assert not valid(bottom=["A1", ""])  # three of them
    assert not valid(kind="country-road")
