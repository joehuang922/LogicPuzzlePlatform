"""Tests for the Heyamaru parser.

Heyamaru's board is Heyawake's, so the parser reuses its rooms and clue reading.
The rooms are deterministic and pinned on the two puzzle photos in
``docs/heyamaru/`` at full size and the Android upload size (2000px long side);
each photo also shows other boards (the example and its answer, a cut-off
neighbour). A live test (skipped without EasyOCR) reads every clue and must match
the hand-checked ``<sample>.canon.json`` exactly: each pinned canon has a unique
solution (``<sample>.solution.json``). ``example.canon.json`` is a rules sample
only: its photo shows the question beside its answer.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.heyamaru.parser import HeyamaruParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.validate import validate_canon

DOCS_DIR = Path(__file__).parents[2] / "docs" / "heyamaru"
SAMPLES = ["board-heyamaru-1", "board-heyamaru-2"]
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


def _rooms(rooms: list[dict]) -> list[tuple]:
    return [(room["r"], room["c"], room["w"], room["h"]) for room in rooms]


@pytest.mark.parametrize("name", SAMPLES)
@pytest.mark.parametrize("size", SIZES)
def test_finds_the_grid_and_rooms(name, size):
    got = HeyamaruParser()._parse_image(_image(name, size)).model_dump()
    assert (got["width"], got["height"]) == (6, 6)
    assert _rooms(got["rooms"]) == _rooms(_canon(name)["rooms"])


@pytest.mark.parametrize("size", SIZES)
def test_reads_every_clue_with_easyocr(size):
    pytest.importorskip("easyocr")
    parser = _easyocr_parser()
    for name in SAMPLES:
        assert parser._parse_image(_image(name, size)).model_dump() == _canon(name), name


@lru_cache(maxsize=1)
def _easyocr_parser() -> HeyamaruParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return HeyamaruParser(ocr_backend=EasyOcrBackend())


@pytest.mark.parametrize("name", [*SAMPLES, "example"])
def test_sample_canons_are_valid(name):
    canon = _canon(name)
    validate_canon("heyamaru", canon)
    assert HeyamaruParser().validate(PuzzleData(puzzle_type="heyamaru", grid=canon))


def test_validate_allows_a_clue_up_to_twice_the_room():
    board = lambda clue: PuzzleData(  # noqa: E731
        puzzle_type="heyamaru", grid={"width": 2, "height": 1, "rooms": [{"r": 0, "c": 0, "w": 2, "h": 1, "clue": clue}]}
    )
    assert HeyamaruParser().validate(board(4))
    assert not HeyamaruParser().validate(board(5))
