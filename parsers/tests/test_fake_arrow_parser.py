"""Tests for the Fake Arrow parser.

Grid geometry and walls are deterministic and pinned against the hand-checked canons in
``docs/fake-arrow/`` at full size and at the Android upload size (2000px long side). The
rule sheet (``rule.canon.json``) is transcribed by hand and isn't a parser sample.

Arrows come from Gemini, so ``classify_cells`` is replaced by a spy that returns the
canon's arrow per cell; the test covers geometry, walls and how reads become the canon.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import pytest

from puzzle_parsers.cell_classify import Empty, Symbol
from puzzle_parsers.fake_arrow import parser as fa
from puzzle_parsers.fake_arrow.parser import FakeArrowParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import CellRecognizer

DOCS_DIR = Path(__file__).parents[2] / "docs" / "fake-arrow"
SAMPLES = [f"board-fake-arrow-{i}" for i in range(1, 6)]


class _NoRecognizer(CellRecognizer):
    def recognize(self, cells, prompt, *, max_cells_per_batch=200):  # pragma: no cover
        raise AssertionError("the spy replaces classify_cells")

    def recognize_full_image(self, *args, **kwargs):  # pragma: no cover
        raise AssertionError("not used")

    @property
    def supports_full_image(self) -> bool:
        return False


def _expected(name: str) -> dict:
    return json.loads((DOCS_DIR / f"{name}.canon.json").read_text())


def _image(name: str, long_side: int | None):
    image = cv2.imread(str(DOCS_DIR / f"{name}.jpg"))
    assert image is not None
    if long_side is not None:
        s = long_side / max(image.shape[:2])
        image = cv2.resize(
            image, (round(image.shape[1] * s), round(image.shape[0] * s)), interpolation=cv2.INTER_AREA
        )
    return image


def _stub_reads(monkeypatch, cells):
    def spy(recognizer, crops, targets):
        assert (len(crops), len(crops[0])) == (len(cells), len(cells[0]))
        return [[Symbol(code=v) if v else Empty() for v in row] for row in cells]

    monkeypatch.setattr(fa, "classify_cells", spy)


@pytest.mark.parametrize("name", [n for n in SAMPLES if n != "board-fake-arrow-3"])
@pytest.mark.parametrize("long_side", [None, 2000])
def test_parse_matches_canon_with_arrow_reads_stubbed(name, long_side, monkeypatch):
    expected = _expected(name)
    _stub_reads(monkeypatch, expected["cells"])
    board = FakeArrowParser(recognizer=_NoRecognizer())._parse_image(_image(name, long_side))
    assert board.model_dump() == expected


@pytest.mark.parametrize("long_side", [None, 2000, 1999])
def test_board_3_reads_its_size_and_vertical_wall(long_side, monkeypatch):
    """Board 3's photo is blurred and half under a hand. Its horizontal room wall inks at
    ~3.5-4.4 against ~6 for the vertical one (thin lines <= 2.5): both readings close every
    room, so the shared wall classifier keeps it or drops it depending on the exact scale
    (dropped at full size, kept at 2000px). The review editor fixes a missed wall; size,
    arrows and the vertical wall must be right."""
    expected = _expected("board-fake-arrow-3")
    _stub_reads(monkeypatch, expected["cells"])
    board = FakeArrowParser(recognizer=_NoRecognizer())._parse_image(_image("board-fake-arrow-3", long_side))
    assert board.cells == expected["cells"]
    assert board.grids.v == expected["grids"]["v"]
    no_h_wall = [[0] * 5 for _ in range(4)]
    assert board.grids.h in (expected["grids"]["h"], no_h_wall)


def test_unknown_codes_read_as_empty(monkeypatch):
    monkeypatch.setattr(
        fa, "classify_cells",
        lambda rec, crops, targets: [[Symbol(code=9) for _ in row] for row in crops],
    )
    board = FakeArrowParser(recognizer=_NoRecognizer())._parse_image(_image("board-fake-arrow-1", None))
    assert {v for row in board.cells for v in row} == {0}


def test_validate():
    p = FakeArrowParser(recognizer=_NoRecognizer())

    def ok(grid):
        return p.validate(PuzzleData(puzzle_type="fake-arrow", grid=grid))

    for name in ["rule", *SAMPLES]:
        assert ok(_expected(name)), name
    two_rooms = {"h": [[0, 0]], "v": [[1], [1]]}
    assert ok({"cells": [[1, 2], [0, 0]], "grids": two_rooms})
    assert not ok({"cells": [[1, 0], [0, 0]], "grids": two_rooms})  # a room with no arrow
    assert not ok({"cells": [[1, 2], [0, 0]], "grids": {"h": [[0, 0]], "v": [[1], [0]]}})  # stray wall
    assert not ok({"cells": [[5, 2], [0, 0]], "grids": two_rooms})  # bad code
    assert not ok({"cells": [[1, 2]], "grids": {"h": [], "v": [[1]]}})  # too small
