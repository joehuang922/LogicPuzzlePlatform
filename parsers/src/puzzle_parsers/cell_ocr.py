"""Shared cell-clue OCR for every EasyOCR-backed grid parser.

All of our sources print clues in the same Nikoli font, so every parser crops
cells and reads them the same way. The only per-puzzle settings are the
puzzle's clue rules, never OCR tuning:

- ``allow_multi_digits``: a clue may have two-plus digits (``10``). Off only
  where clues are single digits by definition (sudoku, akari, slitherlink...).
- ``allow_zero``: ``0`` is a real clue (heyawake, slitherlink, akari). Empty
  cells then read ``-1``; otherwise empty is ``0``.
- ``max_value``: the largest single-digit clue (akari 4, slitherlink 3).
  Narrowing the allowlist stops look-alikes outside the range (``1`` -> ``7``).
- ``allow_question``: a ``?`` is a clue (chain block). It reads as
  ``QUESTION_MARK``: the backend tells it by shape (a hook with a dot below;
  EasyOCR itself reads the Nikoli ``?`` as ``2``), so the crop must keep the
  dot (a smaller vertical ``crop_cell`` margin).

The crop trims less horizontally than vertically: a two-digit clue such as
``10`` is printed nearly cell-wide, and a symmetric 20% trim cut its ``0`` off.
The confidence floor drops grid-line fragments and smudges that would
otherwise surface as ghost clues.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Sequence

import numpy as np
from numpy.typing import NDArray

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend
    from puzzle_parsers.relay_labels import RelayLabel

CELL_MARGIN_Y = 0.15
CELL_MARGIN_X = 0.10
MIN_CONFIDENCE = 0.2
# What a cell holding a ``?`` reads as with ``allow_question`` (the backend's
# sentinel; below every digit and the empty ``-1``).
QUESTION_MARK = -2


def crop_cell(
    image: NDArray,
    y1: float,
    y2: float,
    x1: float,
    x2: float,
    *,
    margin: float | tuple[float, float] | None = None,
) -> NDArray:
    """Inner crop of the cell bounded by ``y1..y2`` / ``x1..x2``.

    ``margin`` is the fraction of the cell trimmed off each side, one value or
    ``(y, x)``; the default is the OCR crop (``CELL_MARGIN_Y`` /
    ``CELL_MARGIN_X``). It depends on where the puzzle puts content: 0 for
    the full cell when marks reach the edges (kakuro's corner numbers,
    pencils), ~0.2-0.25 for a fill test that samples only the centre.
    Clamped to the image; a degenerate crop becomes a small white patch so the
    recognizer reads it as empty instead of failing.
    """
    if margin is None:
        margin = (CELL_MARGIN_Y, CELL_MARGIN_X)
    elif not isinstance(margin, tuple):
        margin = (margin, margin)
    h, w = image.shape[:2]
    my = int((y2 - y1) * margin[0])
    mx = int((x2 - x1) * margin[1])
    cy1, cy2 = max(0, int(y1) + my), min(h, int(y2) - my)
    cx1, cx2 = max(0, int(x1) + mx), min(w, int(x2) - mx)
    roi = image[cy1:cy2, cx1:cx2]
    if roi.size == 0:
        shape = (10, 10) if image.ndim == 2 else (10, 10, image.shape[2])
        roi = np.full(shape, 255, dtype=np.uint8)
    return roi


def crop_grid_cells(
    image: NDArray, h_lines: Sequence[float], v_lines: Sequence[float]
) -> list[list[NDArray]]:
    """Crop every cell of the grid whose lines are ``h_lines`` / ``v_lines``."""
    return [
        [
            crop_cell(image, h_lines[r], h_lines[r + 1], v_lines[c], v_lines[c + 1])
            for c in range(len(v_lines) - 1)
        ]
        for r in range(len(h_lines) - 1)
    ]


def read_cells(
    ocr: OcrBackend | None,
    cell_rois: list[list[NDArray]],
    *,
    allow_multi_digits: bool,
    allow_zero: bool = False,
    max_value: int | None = None,
    allow_question: bool = False,
    relay_labels: Sequence[RelayLabel] = (),
) -> list[list[int]]:
    """Read one clue per crop (dark digits on a light ground).

    Empty or unreadable cells are ``0``, or ``-1`` when ``allow_zero``; a ``?``
    is ``QUESTION_MARK`` when ``allow_question``. The cells of
    ``relay_labels`` (``relay_labels.find_relay_labels``) hold no clue: they
    read empty, whatever the letter and its square look like.
    """
    if relay_labels:
        skip = {(lab.r, lab.c) for lab in relay_labels}
        cell_rois = [
            [_white(roi) if (r, c) in skip else roi for c, roi in enumerate(row)]
            for r, row in enumerate(cell_rois)
        ]
    empty = -1 if allow_zero else 0
    if ocr is None:
        return [[empty] * len(row) for row in cell_rois]
    low = 0 if allow_zero else 1
    high = 9 if allow_multi_digits or max_value is None else min(9, max_value)
    if allow_multi_digits:
        allowlist = "0123456789"
    else:
        allowlist = "".join(str(d) for d in range(low, high + 1))
    if allow_question:
        allowlist += "?"
    raw = ocr.recognize_cells(
        cell_rois,
        multi_digit=allow_multi_digits,
        min_confidence=MIN_CONFIDENCE,
        allowlist=allowlist,
    )

    def clean(v: int) -> int:
        if allow_question and v == QUESTION_MARK:
            return v
        if v < low or (max_value is not None and v > max_value):
            return empty
        return v

    return [[clean(v) for v in row] for row in raw]


def read_grid_clues(
    ocr: OcrBackend | None,
    image: NDArray,
    h_lines: Sequence[float],
    v_lines: Sequence[float],
    *,
    allow_multi_digits: bool,
    allow_zero: bool = False,
    max_value: int | None = None,
    allow_question: bool = False,
    relay_labels: Sequence[RelayLabel] = (),
) -> list[list[int]]:
    """Crop and read every cell of a grid in one batch."""
    rois = crop_grid_cells(image, h_lines, v_lines)
    return read_cells(
        ocr, rois, allow_multi_digits=allow_multi_digits,
        allow_zero=allow_zero, max_value=max_value, allow_question=allow_question,
        relay_labels=relay_labels,
    )


def _white(roi: NDArray) -> NDArray:
    return np.full_like(roi, 255)
