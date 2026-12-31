"""Relay label cells: the boxed letters that link the questions of a relay.

A magazine relay prints consecutive questions as a chain: a cell of one
question is marked with a small letter (``A``, ``B``, ...) and a thin square
open at its top-left corner, where the letter sits, and the same letter marks a
cell of the next question. Both cells hold the same digit, which the reader
carries over (see ``docs/relay/relay.md``).

A label cell holds no given, so every sudoku-family parser finds them before
reading its givens and blanks them (``read_cells`` / ``read_grid_clues`` take
``relay_labels``): otherwise the letter or the square reads as a digit (a
``B`` as an ``8``). The labels found during ``PuzzleParser.parse`` are kept for
its result (``PuzzleData.relay_labels``), so a parser only has to call
``find_relay_labels`` once, on its givens' cells.

A cell counts as a label when the square's four sides are there (the left and
top ones only where the letter leaves them) and its middle is empty: a given
digit fills the middle and draws no long thin lines along the cell's sides.
"""
from __future__ import annotations

from collections.abc import Sequence
from contextvars import ContextVar
from dataclasses import dataclass
from typing import TYPE_CHECKING

import cv2
import numpy as np
from numpy.typing import NDArray

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

# Cells are tested at this size.
_SIZE = 80
# The square's sides, as fractions of the cell: (band to search, span along
# the side that must be inked). The right and bottom sides are whole; the top
# side starts right of the letter and the left side below it.
_RIGHT = ((0.68, 0.95), (0.35, 0.80))
_BOTTOM = ((0.68, 0.95), (0.35, 0.80))
_TOP = ((0.04, 0.32), (0.50, 0.80))
_LEFT = ((0.04, 0.32), (0.55, 0.80))
# Inked fraction of that span a side needs.
_SIDE_COVER = 0.8
# The square's inside (well clear of its sides and the letter) holds at most
# this fraction of ink: a given digit fills it.
_MIDDLE = (0.40, 0.62)
_MIDDLE_MAX_INK = 0.02
# Where the letter sits: above the left side, left of the top side.
_LETTER_Y = (0.0, 0.44)
_LETTER_X = (0.0, 0.34)
# The letter is a mark of its own there, at least this fraction of the cell
# (off the cell's edge, where grid lines run, and apart from the square). Giant
# sudokus box their answer cells in a closed square with no letter, whose
# corner is part of the square.
_LETTER_MIN_AREA = 0.004

# Labels found by the parse running in this context (set by PuzzleParser.parse).
_found: ContextVar[list[RelayLabel] | None] = ContextVar("relay_labels", default=None)


@dataclass(frozen=True)
class RelayLabel:
    """A label cell: its letter (``"?"`` when unread) and position."""

    label: str
    r: int
    c: int

    def as_dict(self) -> dict:
        return {"label": self.label, "r": self.r, "c": self.c}


Box = tuple[float, float, float, float]  # y1, y2, x1, x2 of a whole cell


def find_relay_labels(
    ocr: OcrBackend | None,
    image: NDArray,
    boxes: Sequence[Sequence[Box]],
) -> list[RelayLabel]:
    """The label cells among ``boxes[r][c]`` (whole cells, ``y1, y2, x1, x2``).

    ``image`` is the board (gray or BGR) the boxes are in. Positions are the
    boxes' row and column. The labels are also recorded for the running
    ``PuzzleParser.parse``.
    """
    from puzzle_parsers.cell_ocr import crop_cell

    gray = image if image.ndim == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    cells: list[tuple[int, int, NDArray]] = []
    for r, row in enumerate(boxes):
        for c, (y1, y2, x1, x2) in enumerate(row):
            crop = crop_cell(gray, y1, y2, x1, x2, margin=0)
            if is_label_cell(crop):
                cells.append((r, c, crop))
    letters = read_letters(ocr, [crop for _, _, crop in cells])
    labels = [RelayLabel(letter or "?", r, c) for (r, c, _), letter in zip(cells, letters)]
    found = _found.get()
    if found is not None:
        found.extend(labels)
    return labels


def grid_boxes(h_lines: Sequence[float], v_lines: Sequence[float]) -> list[list[Box]]:
    """The cells of the grid whose lines are ``h_lines`` / ``v_lines``."""
    return [
        [(h_lines[r], h_lines[r + 1], v_lines[c], v_lines[c + 1]) for c in range(len(v_lines) - 1)]
        for r in range(len(h_lines) - 1)
    ]


def _ink(cell: NDArray) -> NDArray | None:
    """The cell at ``_SIZE`` px as a boolean ink mask, or None when blank."""
    small = cv2.resize(cell, (_SIZE, _SIZE), interpolation=cv2.INTER_AREA)
    lo, hi = np.percentile(small, (2, 98))
    if hi - lo < 40:
        return None
    return small < (lo + hi) / 2


def _side(ink: NDArray, band: tuple[float, float], span: tuple[float, float], vertical: bool) -> bool:
    b0, b1 = (int(f * _SIZE) for f in band)
    s0, s1 = (int(f * _SIZE) for f in span)
    if vertical:  # columns b0..b1, rows s0..s1
        cover = ink[s0:s1, b0:b1].mean(axis=0)
    else:
        cover = ink[b0:b1, s0:s1].mean(axis=1)
    return bool(cover.max() >= _SIDE_COVER)


def is_label_cell(cell: NDArray) -> bool:
    """Whether a whole-cell crop (gray, dark on light) is a relay label cell."""
    if cell.size == 0:
        return False
    ink = _ink(cell)
    if ink is None:
        return False
    m0, m1 = (int(f * _SIZE) for f in _MIDDLE)
    if ink[m0:m1, m0:m1].mean() > _MIDDLE_MAX_INK:
        return False
    return (
        _side(ink, *_RIGHT, vertical=True)
        and _side(ink, *_BOTTOM, vertical=False)
        and _side(ink, *_TOP, vertical=False)
        and _side(ink, *_LEFT, vertical=True)
        and _has_letter(ink)
    )


def _has_letter(ink: NDArray) -> bool:
    _, _, stats, _ = cv2.connectedComponentsWithStats(ink.astype(np.uint8), connectivity=8)
    y_max, x_max = _LETTER_Y[1] * _SIZE, _LETTER_X[1] * _SIZE
    for x, y, w, h, area in stats[1:]:
        off_edge = x > 0 and y > 0 and x + w < _SIZE and y + h < _SIZE
        if off_edge and area >= _LETTER_MIN_AREA * _SIZE * _SIZE and x + w <= x_max and y + h <= y_max:
            return True
    return False


def read_letters(ocr: OcrBackend | None, cells: list[NDArray]) -> list[str | None]:
    """The letter of each label cell (whole-cell crops); ``None`` when unread."""
    # A backend without letter reading (a test's stand-in) reads none.
    recognize = getattr(ocr, "recognize_letters", None)
    if recognize is None or not cells:
        return [None] * len(cells)
    crops = []
    for cell in cells:
        h, w = cell.shape[:2]
        crops.append(cell[int(_LETTER_Y[0] * h):int(_LETTER_Y[1] * h), int(_LETTER_X[0] * w):int(_LETTER_X[1] * w)])
    return recognize(crops, allowlist=LETTERS)


class collect_relay_labels:
    """Context in which ``find_relay_labels`` records what it finds (one parse)."""

    def __enter__(self) -> list[RelayLabel]:
        self.labels: list[RelayLabel] = []
        self._token = _found.set(self.labels)
        return self.labels

    def __exit__(self, *exc: object) -> None:
        _found.reset(self._token)


def locate_relay_labels(image: NDArray, ocr: OcrBackend | None) -> dict:
    """The labels of a photo of one board, before its type is known.

    For the relay page's first step (``lambda_handler`` mode ``relayLabels``):
    finds the board as every parser does (``rectify_board``), its grid lines,
    and the label cells. Returns ``rows``, ``cols``, ``labels`` and ``cells``:
    each cell's outline (TL, TR, BR, BL) in ``image`` px, so the page can draw
    the labels on the photo and turn a tap into a cell. The outlines follow the
    board's four corners, not a curved page's bend. Raises ``ValueError`` (or
    ``BoardNotFoundError``) when the board or its grid can't be found.
    """
    from puzzle_parsers.board_grid import BoardGrid
    from puzzle_parsers.grid_utils import find_grid_lines, rectify_board

    board = rectify_board(image)
    h_lines, v_lines = find_grid_lines(cv2.cvtColor(board.warped, cv2.COLOR_BGR2GRAY))
    grid = board.to_native(BoardGrid(warped=board.warped, h_lines=h_lines, v_lines=v_lines))
    rows, cols = grid.rows, grid.cols
    if rows < 2 or cols < 2:
        raise ValueError(f"Found a {rows}x{cols} grid")
    labels = find_relay_labels(ocr, grid.warped, grid_boxes(grid.h_lines, grid.v_lines))

    nh, nw = board.native.shape[:2]
    to_image = cv2.getPerspectiveTransform(
        np.float32([[0, 0], [nw, 0], [nw, nh], [0, nh]]), np.float32(board.quad)
    )
    ys, xs = np.meshgrid(grid.h_lines, grid.v_lines, indexing="ij")
    points = cv2.perspectiveTransform(
        np.stack([xs, ys], axis=-1).reshape(-1, 1, 2).astype(np.float32), to_image
    ).reshape(rows + 1, cols + 1, 2)

    def corner(r: int, c: int) -> list[float]:
        x, y = points[r, c]
        return [round(float(x), 1), round(float(y), 1)]

    cells = [
        [[corner(r, c), corner(r, c + 1), corner(r + 1, c + 1), corner(r + 1, c)] for c in range(cols)]
        for r in range(rows)
    ]
    return {"rows": rows, "cols": cols, "labels": [lab.as_dict() for lab in labels], "cells": cells}
