"""Tests for the Color Nonogram (カラーロジック) parser.

One hand-held photo (Q9) in ``docs/color-nonogram/``. Its canon was transcribed by hand
and has exactly one solution, a pagoda, which is one of the magazine's answer choices.

The grid, which cells hold a clue, and their colors are deterministic, and pinned against
the canon with the digits stubbed: at full size, at the Android upload size (2000 px long
side), and on altered copies (tilt, a shadow with warm light, a bowed page). A live test
(skipped without EasyOCR) reads the digits too.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
import pytest

from puzzle_parsers.color_nonogram import parser as cp
from puzzle_parsers.color_nonogram.colors import INKS, name_inks
from puzzle_parsers.color_nonogram.parser import ColorNonogramParser
from puzzle_parsers.models import PuzzleData

ROOT = Path(__file__).parents[2]
SAMPLE = ROOT / "docs" / "color-nonogram" / "board-color-nonogram-1"


def _expected() -> dict:
    return json.loads(Path(f"{SAMPLE}.canon.json").read_text())


def _tilt(image):
    h, w = image.shape[:2]
    return cv2.warpAffine(image, cv2.getRotationMatrix2D((w / 2, h / 2), 3, 1), (w, h), borderValue=(200, 200, 200))


def _shade(image):
    side = np.linspace(1, 0.6, image.shape[1])[None, :, None]
    return (image * side * np.array([0.75, 0.92, 1.0])).astype(np.uint8)


def _bow(image):
    h, w = image.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return cv2.remap(image, x, y + 14 * np.sin(x / w * np.pi), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def _android(image):
    f = 2000 / max(image.shape[:2])
    return cv2.resize(image, None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC if f > 1 else cv2.INTER_AREA)


def _small(image):
    return cv2.resize(image, None, fx=0.75, fy=0.75, interpolation=cv2.INTER_AREA)


def _same(image):
    return image


def _image(change=_same):
    image = cv2.imread(f"{SAMPLE}.jpg")
    assert image is not None
    return change(image)


@pytest.mark.parametrize("change", [_same, _android, _small, _tilt, _shade, _bow])
def test_grid_and_colors_match_the_canon(change, monkeypatch):
    expected = _expected()
    # The parser reads each line outward from the grid.
    numbers = [run["count"] for clue in expected["rowClues"] + expected["colClues"] for run in clue[::-1]]

    def cells_spy(ocr, rois, *, allow_multi_digits, allow_zero=False, max_value=None):
        assert allow_multi_digits and not allow_zero and max_value is None
        assert len(rois) == 1 and len(rois[0]) == len(numbers)  # one crop per printed number
        # Dark digits on a light ground, whatever the clue's colors.
        assert all(np.median(roi) > 128 for roi in rois[0])
        return [numbers]

    monkeypatch.setattr(cp, "read_cells", cells_spy)
    assert ColorNonogramParser(ocr_backend=object())._parse_image(_image(change)).model_dump() == expected


@pytest.mark.parametrize("change", [_same, _android])
def test_live_ocr_reads_the_canon(change):
    pytest.importorskip("easyocr")
    from puzzle_parsers.recognition import EasyOcrBackend

    parser = ColorNonogramParser(ocr_backend=EasyOcrBackend())
    assert parser._parse_image(_image(change)).model_dump() == _expected()


def test_ink_names_are_the_schemas():
    schema = json.loads((ROOT / "schemas" / "canon" / "color-nonogram.json").read_text())
    assert list(INKS) == schema["properties"]["palette"]["items"]["enum"]


def test_every_ink_is_told_apart_even_washed_out():
    names = list(INKS)
    looks = np.array(list(INKS.values())) / 255.0
    assert name_inks(np.repeat(looks, 5, axis=0)) == [n for n in names for _ in range(5)]
    washed = 0.35 + 0.65 * looks  # the sample photo's black is 36% of its white
    assert name_inks(np.repeat(washed, 5, axis=0)) == [n for n in names for _ in range(5)]


def test_no_grid_is_an_error():
    with pytest.raises(ValueError):
        ColorNonogramParser(ocr_backend=object())._parse_image(np.full((400, 400, 3), 255, np.uint8))


def test_validate():
    parser = ColorNonogramParser()
    good = _expected()

    def ok(**change) -> bool:
        return parser.validate(PuzzleData(puzzle_type="color-nonogram", grid={**good, **change}))

    assert ok()
    assert not ok(palette=["black"])
    assert not ok(palette=["black", "red", "orange", "teal"])
    assert not ok(rowClues=[])
    assert not ok(rowClues=[[{"count": 26, "color": 1}], *good["rowClues"][1:]])
