"""Relay label cells (docs/relay): the boxed letters linking a relay's questions.

The samples are three consecutive magazine questions, docs/relay/relay-164..166:
164 carries A to 165, which carries B to 166, which carries C to the next one.
Each is read at full and Android upload size (longest side 2000px). Their
canons (*.canon.json) are the givens alone: label cells hold no given.

Every other sudoku-family sample must have no label at all: giant sudokus box
their answer cells in a closed square with no letter, which is not a label.
"""
from __future__ import annotations

import json
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

from puzzle_parsers import base
from puzzle_parsers.cell_ocr import read_cells
from puzzle_parsers.relay_labels import RelayLabel, collect_relay_labels, is_label_cell
from puzzle_parsers.sudoku.parser import SudokuParser

PARSERS_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PARSERS_ROOT))  # lambda_handler
DOCS = Path(__file__).parents[2] / "docs"
RELAY = {
    "164": [("A", 8, 8)],
    "165": [("B", 5, 7), ("A", 8, 0)],
    "166": [("C", 5, 4), ("B", 6, 7)],
}
SIZES = [None, 2000]


class _NoOcr:
    """Reads no digit and no letter: for the cell-shape checks."""

    supports_full_image = False

    def recognize_cells(self, cells, **_):
        return [[-1] * len(row) for row in cells]


def _image(name: str, size: int | None) -> Image.Image:
    img = Image.open(DOCS / "relay" / f"relay-{name}.jpg").convert("RGB")
    if size and max(img.size) > size:
        s = size / max(img.size)
        img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    return img


def _canon(name: str) -> dict:
    return json.loads((DOCS / "relay" / f"relay-{name}.canon.json").read_text())


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("name", sorted(RELAY))
def test_label_cells_found_without_ocr(name, size):
    # The cells come from their shape alone; with no OCR the letters are unread.
    with collect_relay_labels() as labels:
        SudokuParser(ocr_backend=_NoOcr())._parse(_image(name, size))
    assert sorted((lab.r, lab.c) for lab in labels) == sorted((r, c) for _, r, c in RELAY[name])
    assert {lab.label for lab in labels} == {"?"}


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("name", sorted(RELAY))
def test_reads_givens_and_labels_with_easyocr(name, size, monkeypatch):
    pytest.importorskip("easyocr")
    monkeypatch.setattr(base, "default_metadata_extractor", lambda: None)
    data = _easyocr_parser().parse(_image(name, size))
    assert data.grid == _canon(name)
    assert sorted(data.relay_labels, key=lambda d: (d["r"], d["c"])) == [
        {"label": label, "r": r, "c": c} for label, r, c in sorted(RELAY[name], key=lambda t: (t[1], t[2]))
    ]


@pytest.mark.parametrize("size", SIZES)
@pytest.mark.parametrize("name", sorted(RELAY))
def test_locates_labels_before_the_type_is_known(name, size):
    pytest.importorskip("easyocr")
    import cv2

    from puzzle_parsers.relay_labels import locate_relay_labels

    img = cv2.cvtColor(np.asarray(_image(name, size)), cv2.COLOR_RGB2BGR)
    found = locate_relay_labels(img, _easyocr_parser().ocr)
    assert (found["rows"], found["cols"]) == (9, 9)
    assert sorted((d["label"], d["r"], d["c"]) for d in found["labels"]) == sorted(RELAY[name])
    # Outlines are in the photo's px: the board's cells tile it in order.
    cells = np.array(found["cells"])
    assert cells.shape == (9, 9, 4, 2)
    assert (cells[:, 1:, 0, 0] > cells[:, :-1, 0, 0]).all()
    assert (cells[1:, :, 0, 1] > cells[:-1, :, 0, 1]).all()
    assert 0 <= cells[..., 0].min() and cells[..., 0].max() <= img.shape[1]
    assert 0 <= cells[..., 1].min() and cells[..., 1].max() <= img.shape[0]


def test_label_cells_read_empty():
    class ReadsFive:
        def recognize_cells(self, cells, **_):
            return [[-1 if (roi == 255).all() else 5 for roi in row] for row in cells]

    rois = [[np.zeros((20, 20), np.uint8)] * 3] * 2
    hints = read_cells(ReadsFive(), rois, allow_multi_digits=False, relay_labels=[RelayLabel("B", 1, 2)])
    assert hints == [[5, 5, 5], [5, 5, 0]]


def test_blank_and_given_cells_are_not_labels():
    blank = np.full((80, 80), 255, np.uint8)
    framed = blank.copy()
    framed[8:72, 8] = framed[8:72, 72] = 0
    framed[8, 8:72] = framed[72, 8:72] = 0  # a closed square: an answer box, no letter
    assert not is_label_cell(blank)
    assert not is_label_cell(framed)


# Every sudoku-family parser and its samples (rules pages, which hold no board, left out).
_FAMILY = {
    1: ["sudoku/*.jpg", "combo-sudoku/board_sudoku.jpg"],
    2: ["combo-sudoku/*.jpg"],
    29: ["unequal-sudoku/*board*.jpg"],
    52: ["zigzag-sudoku/*board*.jpg"],
    53: ["chain-sudoku/*board*.jpg"],
    63: ["diagonal-sudoku/*board*.jpg"],
    64: ["joint-sudoku/*board*.jpg"],
    65: ["framed-sudoku/*board*.jpg"],
    66: ["calc-sudoku/*board*.jpg"],
    72: ["arrow-sudoku/*board*.jpg"],
}
_SAMPLES = [
    (type_id, str(path.relative_to(DOCS)))
    for type_id, patterns in _FAMILY.items()
    for pattern in patterns
    for path in sorted(DOCS.glob(pattern))
]


def test_family_samples_listed():
    assert len({t for t, _ in _SAMPLES}) == len(_FAMILY)


@pytest.mark.parametrize("type_id, name", _SAMPLES)
def test_no_labels_on_other_samples(type_id, name, monkeypatch):
    import lambda_handler

    monkeypatch.setattr(lambda_handler, "_get_ocr", lambda: _NoOcr())
    parser = lambda_handler._build_parser(type_id)
    if isinstance(parser, SudokuParser):
        parser._ocr = _NoOcr()
    with collect_relay_labels() as labels:
        parser._parse(Image.open(DOCS / name).convert("RGB"))
    assert labels == []


@lru_cache(maxsize=1)
def _easyocr_parser() -> SudokuParser:
    from puzzle_parsers.recognition import EasyOcrBackend

    return SudokuParser(ocr_backend=EasyOcrBackend())
