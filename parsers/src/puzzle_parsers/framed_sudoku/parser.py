"""Framed sudoku parser.

The board is a standard 9x9 sudoku whose cages (frames) are outlined by thin
dashed lines drawn a little inside their cells; a cage's sum is printed small
in the top-left corner of its first cell, and givens are large centred digits.

- Cage walls are not thick borders (``classify_border_thickness`` reads thick
  vs thin *grid* lines); each cell side is scanned for its own dashed outline.
  A strip parallel to the side is sampled at every inset from the grid line to
  a fifth of a cell, and its ink/paper transitions are counted: a dashed line
  gives many short runs, while a solid grid or box line, blank paper or a digit
  stroke give few. (Next to a thick box line the dash sits close to the line,
  so a dark-to-light valley can't tell it apart; the runs can.) An edge between
  two cells is a wall when the two facing sides together read as dashed.
- Sums are read first, only on each cage's first cell (reading order), from a
  crop of its top-left corner keeping only the sum's ink: the cell's top and
  left lines, the given beneath (bold strokes entering from the crop's right or
  bottom; the sum often touches it) and dashes are whitened (`_keep_digit_ink`).
- Givens are read from the usual cell crop with a read sum's corner blanked.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.framed_sudoku.grid_detector import SIZE, detect_framed_sudoku_grid
from puzzle_parsers.framed_sudoku.models import FramedSudokuBoard, FramedSudokuEdges
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.relay_labels import find_relay_labels, grid_boxes

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

# Ink threshold on the warped grey board (print is dark blue on white).
_INK = 160
# How deep into a cell the dashed outline is looked for, as a fraction of a cell.
_DASH_REACH = 0.2
# How far (in cells) from the found grid line its real ruling is looked for.
_RULING_SLACK = 0.08
# A side reads as dashed with this many dash runs per cell length along the strip;
# two facing sides add up (both draw their own outline).
_WALL_RUNS = 5.5
# The span of a side that is sampled (fractions along it). The top and left sides
# skip the corner where a sum may sit.
_FAR_SPAN = (0.4, 0.85)
_FULL_SPAN = (0.15, 0.85)
# The sum's corner: the crop read for a sum, and the part blanked before reading a
# given, as (y2, x2) fractions of the cell from its top-left.
_SUM_BOX = (0.36, 0.55)
_SUM_BLANK = (0.26, 0.36)
# Ink in the sum crop shorter than this (fraction of a cell) is a dash, not a digit.
_SUM_MIN_HEIGHT = 0.09
# Ink narrower than this is a line's rim; a sum's 1 is about 0.05 cell wide.
_SUM_MIN_WIDTH = 0.025
# Straight ink along the sum crop's top (left) edge spanning at least this
# fraction of its width (height) is the cell's grid or box line.
_LINE_FILL = 0.9
# How far in from the crop's top and left edges a grid or box line may lie.
_SUM_LINE_BAND = 0.08
# Ink with strokes at least this thick (fraction of a cell) is a given digit's.
_BOLD_STROKE = 0.072


def _ruling(ink: NDArray, pos: int, span: slice, cell: float, horizontal: bool) -> int:
    """The grid line's real place near `pos`: the most inked row (column) within
    `_RULING_SLACK` of a cell, along `span` of it. A solid ruling is ink almost all
    along; a dashed outline beside it is about half."""
    n = ink.shape[0] if horizontal else ink.shape[1]
    k = max(1, int(_RULING_SLACK * cell))
    lo, hi = max(0, pos - k), min(n - 1, pos + k)
    band = ink[lo : hi + 1, span] if horizontal else ink[span, lo : hi + 1]
    if band.size == 0:
        return pos
    fill = band.mean(axis=1 if horizontal else 0)
    return lo + int(np.argmax(fill))


def _dash_runs(ink: NDArray, grid: BoardGrid, r: int, c: int, side: str) -> float:
    """The most dash runs along a strip parallel to `side` of cell (r, c)."""
    y1, y2 = grid.h_lines[r], grid.h_lines[r + 1]
    x1, x2 = grid.v_lines[c], grid.v_lines[c + 1]
    ch, cw = y2 - y1, x2 - x1
    h, w = ink.shape
    a, b = _FAR_SPAN if side in "TL" else _FULL_SPAN
    xs = slice(int(x1 + a * cw), int(x1 + b * cw))
    ys = slice(int(y1 + a * ch), int(y1 + b * ch))
    # Measure the inset from the ruling itself: the grid found by projection can sit a
    # dash's width off it, on the outline.
    if side == "T":
        y1 = _ruling(ink, y1, xs, ch, True)
    elif side == "B":
        y2 = _ruling(ink, y2, xs, ch, True)
    elif side == "L":
        x1 = _ruling(ink, x1, ys, cw, False)
    else:
        x2 = _ruling(ink, x2, ys, cw, False)
    best = 0.0
    for d in range(1, max(2, int(_DASH_REACH * min(ch, cw)))):
        if side == "T":
            seg = ink[min(h - 1, y1 + d), xs]
        elif side == "B":
            seg = ink[max(0, y2 - d), xs]
        elif side == "L":
            seg = ink[ys, min(w - 1, x1 + d)]
        else:
            seg = ink[ys, max(0, x2 - d)]
        if seg.size < 2:
            continue
        # Runs of ink per cell length: transitions / 2, scaled from the span sampled.
        runs = np.abs(np.diff(seg.astype(np.int8))).sum() / 2 / (b - a)
        best = max(best, float(runs))
    return best


def _cage_walls(gray: NDArray, grid: BoardGrid) -> tuple[list[list[int]], list[list[int]]]:
    """Cage walls (h: 8x9, v: 9x8) from the dashed outlines inside the cells."""
    ink = (gray < _INK).astype(np.uint8)
    n = SIZE
    runs = [[{s: _dash_runs(ink, grid, r, c, s) for s in "TBLR"} for c in range(n)] for r in range(n)]
    h = [[int(runs[r][c]["B"] + runs[r + 1][c]["T"] >= 2 * _WALL_RUNS) for c in range(n)] for r in range(n - 1)]
    v = [[int(runs[r][c]["R"] + runs[r][c + 1]["L"] >= 2 * _WALL_RUNS) for c in range(n - 1)] for r in range(n)]
    return h, v


def _cage_heads(h: list[list[int]], v: list[list[int]]) -> set[tuple[int, int]]:
    """Each cage's first cell in reading order (top row, leftmost), as (row, col)."""
    n = SIZE
    seen = [[False] * n for _ in range(n)]
    heads = set()
    for r in range(n):
        for c in range(n):
            if seen[r][c]:
                continue
            heads.add((r, c))  # reading order reaches a cage first at its head
            seen[r][c] = True
            stack = [(r, c)]
            while stack:
                y, x = stack.pop()
                for ny, nx, wall in (
                    (y - 1, x, y > 0 and h[y - 1][x]), (y + 1, x, y < n - 1 and h[y][x]),
                    (y, x - 1, x > 0 and v[y][x - 1]), (y, x + 1, x < n - 1 and v[y][x]),
                ):
                    if 0 <= ny < n and 0 <= nx < n and not wall and not seen[ny][nx]:
                        seen[ny][nx] = True
                        stack.append((ny, nx))
    return heads


def _open(ink: NDArray, kernel: NDArray) -> NDArray:
    """Morphological opening with paper beyond the crop (OpenCV's default erodes
    as if ink continued past the edge, so a digit cut by the edge looked endless)."""
    return cv2.morphologyEx(ink, cv2.MORPH_OPEN, kernel, borderType=cv2.BORDER_CONSTANT, borderValue=0)


def _keep_digit_ink(crop: NDArray, cell: float) -> NDArray:
    """The sum crop with everything but the sum's digits whitened.

    Removed: the cell's top and left lines (rows / columns along those edges
    that are mostly ink), the given digit (bold ink entering from the right or
    bottom edge, which the sum often touches) and short ink (dashes, specks).
    """
    ink = (crop < _INK).astype(np.uint8)
    h, w = ink.shape
    band = max(2, int(round(_SUM_LINE_BAND * cell)))
    rect = cv2.getStructuringElement
    lines = np.zeros_like(ink)
    lines[:band] = _open(ink, rect(cv2.MORPH_RECT, (int(_LINE_FILL * w), 1)))[:band]
    lines[:, :band] |= _open(ink, rect(cv2.MORPH_RECT, (1, int(_LINE_FILL * h))))[:, :band]
    # One pixel more across a line, for its antialiased rim.
    ink &= 1 - cv2.dilate(lines, np.ones((3, 3), np.uint8))
    # A given's strokes are about twice a sum's: an opening keeps its bold ink.
    k = max(3, int(round(_BOLD_STROKE * cell)))
    bold = _open(ink, rect(cv2.MORPH_ELLIPSE, (k, k)))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(bold, connectivity=8)
    given = np.zeros_like(ink)
    for i in range(1, count):
        x, y, bw, bh, _area = stats[i]
        if x + bw == w or y + bh == h:
            given[labels == i] = 1
    ink &= 1 - cv2.dilate(given, np.ones((3, 3), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(ink, connectivity=8)
    out = np.full_like(crop, 255)
    for i in range(1, count):
        x, y, bw, bh, _area = stats[i]
        # Too short for a digit (a dash), or too thin (a line's leftover rim).
        if bh < _SUM_MIN_HEIGHT * cell or bw < _SUM_MIN_WIDTH * cell:
            continue
        # The sum is narrower than the crop: what reaches its right edge is the
        # rest of a given digit.
        if x + bw == w:
            continue
        out[labels == i] = crop[labels == i]
    return out


class FramedSudokuParser(PuzzleParser):
    puzzle_type = "framed-sudoku"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> FramedSudokuBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> FramedSudokuBoard:
        geom = detect_framed_sudoku_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)
        h_walls, v_walls = _cage_walls(gray, geom)
        H, V, n = geom.h_lines, geom.v_lines, SIZE

        # A relay label's letter sits where a sum would: its cell holds neither.
        relay = find_relay_labels(self._ocr, gray, grid_boxes(H, V))

        # Sums: the top-left corner of each cage's first cell (reading order),
        # digit-tall ink only; every other cell is blanked, as it holds no sum.
        heads = _cage_heads(h_walls, v_walls)
        sum_rois = [
            [
                _keep_digit_ink(
                    crop_cell(
                        gray, H[r], H[r] + _SUM_BOX[0] * (H[r + 1] - H[r]),
                        V[c], V[c] + _SUM_BOX[1] * (V[c + 1] - V[c]), margin=0,
                    ),
                    min(H[r + 1] - H[r], V[c + 1] - V[c]),
                )
                if (r, c) in heads
                else np.full((8, 8), 255, np.uint8)
                for c in range(n)
            ]
            for r in range(n)
        ]
        sums = read_cells(self._ocr, sum_rois, allow_multi_digits=True, relay_labels=relay)

        # Givens: single digits 1-9, read with the sum's corner blanked where a sum is.
        blanked = gray.copy()
        for r in range(n):
            for c in range(n):
                if sums[r][c]:
                    y2 = int(H[r] + _SUM_BLANK[0] * (H[r + 1] - H[r]))
                    x2 = int(V[c] + _SUM_BLANK[1] * (V[c + 1] - V[c]))
                    blanked[H[r] : y2, V[c] : x2] = 255
        given_rois = [[crop_cell(blanked, H[r], H[r + 1], V[c], V[c + 1]) for c in range(n)] for r in range(n)]
        hints = read_cells(
            self._ocr, given_rois, allow_multi_digits=False, max_value=SIZE, relay_labels=relay
        )

        if debug_dir:
            save_cell_labels(
                geom,
                [
                    [(f"{sums[r][c]}:" if sums[r][c] else "") + (str(hints[r][c]) if hints[r][c] else "") or None
                     for c in range(n)]
                    for r in range(n)
                ],
                Path(debug_dir) / "05_cells.png",
            )
        return FramedSudokuBoard(hints=hints, sums=sums, edges=FramedSudokuEdges(h=h_walls, v=v_walls))

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = FramedSudokuBoard(**data.grid)
            n = SIZE
            if len(board.hints) != n or any(len(row) != n or not all(0 <= v <= n for v in row) for row in board.hints):
                return False
            if len(board.sums) != n or any(len(row) != n or not all(0 <= v <= 405 for v in row) for row in board.sums):
                return False
            h, v = board.edges.h, board.edges.v
            if len(h) != n - 1 or any(len(row) != n or not all(x in (0, 1) for x in row) for row in h):
                return False
            if len(v) != n or any(len(row) != n - 1 or not all(x in (0, 1) for x in row) for row in v):
                return False
            # A misread wall or sum (a cage without its sum) is left for the editor to
            # flag and fix; it is not a parse failure.
            return True
        except Exception:
            return False

    def to_json(self, board: FramedSudokuBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
