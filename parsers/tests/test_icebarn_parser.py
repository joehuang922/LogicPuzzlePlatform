"""Tests for the Icebarn parser.

No OCR, so the whole pipeline is deterministic: the sample photos in ``docs/icebarn/`` are pinned
exactly at full size, the Android upload size (2000px long side) and 1200px. Photos also show
parts of neighbouring boards. Each canon was checked against its photo and solved with CP-SAT,
and has a unique solution (``*.solution.json``).
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.icebarn.grid_detector import detect_icebarn_grid
from puzzle_parsers.icebarn.parser import IcebarnParser, find_tags, probe_arrow, probe_tags
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "icebarn"
SAMPLES = ["board-icebarn-1", "board-icebarn-2", "board-icebarn-3"]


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
@pytest.mark.parametrize("size", [None, 2000, 1200])
def test_reads_the_board(name, size):
    assert IcebarnParser()._parse_image(_image(name, size)).model_dump() == _canon(name)


@pytest.mark.parametrize("turn, sides", [(1, ("left", "left")), (2, ("bottom", "bottom")), (3, ("right", "right"))])
def test_reads_tags_and_arrows_on_every_side(turn, sides):
    # Sample 2 has IN at the left end of the top and OUT at its right end.
    image = np.ascontiguousarray(np.rot90(_image("board-icebarn-2", 2000), turn))
    board = IcebarnParser()._parse_image(image)
    assert (board.entry.side, board.out.side) == sides
    assert {board.entry.index, board.out.index} == {0, 7}
    assert (board.entry.index == 0) == (turn == 3)
    assert board.cells == np.rot90(_canon("board-icebarn-2")["cells"], turn).tolist()
    assert sum(x > 0 for grid in (board.arrows.h, board.arrows.v) for row in grid for x in row) == 12


@pytest.mark.parametrize("name", SAMPLES)
def test_arrows_and_tags_stand_well_clear_of_the_rest(name):
    image = _image(name, 2000)
    grid = detect_icebarn_grid(image)
    arrows = _canon(name)["arrows"]
    for kind, (dr, dc) in (("h", (1, 2)), ("v", (2, 1))):
        for r, row in enumerate(arrows[kind]):
            for c, arrow in enumerate(row):
                shaft, lean = probe_arrow(grid, 2 * r + dr, 2 * c + dc)
                if arrow == 0:
                    assert shaft < 0.5, (kind, r, c)
                else:
                    assert shaft > 0.9, (kind, r, c)
                    assert abs(lean) > 0.08, (kind, r, c)
    tags = probe_tags(image, grid)
    assert tags[1][0] > 0.27 and tags[2][0] < 0.12


def test_a_missing_tag_leaves_both_at_one_place():
    image = np.full((400, 400, 3), 255, np.uint8)
    cv2.rectangle(image, (100, 100), (300, 300), (0, 0, 0), 3)
    grid = detect_icebarn_grid(_image("board-icebarn-1", 1200))
    grid.quad = np.float32([[100, 100], [300, 100], [300, 300], [100, 300]])
    entry, out = find_tags(image, grid)
    assert entry == out


@pytest.mark.parametrize("name", [*SAMPLES, "rules-example"])
def test_sample_canons_are_valid(name):
    validate_canon("icebarn", _canon(name))
    assert IcebarnParser().validate(PuzzleData(puzzle_type="icebarn", grid=_canon(name)))


def test_validate_rejects_misfit_arrows_misplaced_tags_or_wrong_type():
    def valid(kind="icebarn", **changes):
        grid = {
            "cells": [[0, 1, 0], [0, 0, 0]],
            "arrows": {"h": [[0, 1], [2, 0]], "v": [[0, 0, 1]]},
            "in": {"side": "left", "index": 0},
            "out": {"side": "right", "index": 1},
        }
        return IcebarnParser().validate(PuzzleData(puzzle_type=kind, grid={**grid, **changes}))

    assert valid()
    assert not valid(cells=[[0, 2, 0], [0, 0, 0]])
    assert not valid(arrows={"h": [[0, 1], [2, 0]], "v": [[0, 1]]})
    assert not valid(out={"side": "right", "index": 2})
    assert not valid(out={"side": "left", "index": 0})
    assert not valid(kind="dotchi-loop")
