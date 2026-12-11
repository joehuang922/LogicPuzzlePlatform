"""Dot Plate parser: black dots on grid points and given solid lines on a dashed grid.

No numbers, so no OCR. Everything is read on the rectified board's ink mask (Otsu):

- **Given lines** are solid strokes on dashed lines. They aren't room walls (they end
  mid-board, so the shared wall classifier's dead-end repair would extend them), and
  they differ from the dashed lines by being unbroken, not by being thicker. An edge is
  a given line when ink covers nearly all of its middle (a dash pattern covers ~half).
- **Dots inside the board** are discs much wider than any line: the ink is eroded by a
  disc wider than a line, and a point is a dot when ink survives next to it.
- **Dots on the border** stick out of the board, and the warp may cut just inside the
  border, so only a cap of the dot is left. Just inside the border's inner edge, along
  the border, a dot's ink runs ~0.2 cell wide; a line meeting the border, ~0.05.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser, timed
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.dot_plate.grid_detector import detect_dot_plate
from puzzle_parsers.dot_plate.models import DotPlateBoard, DotPlateGrids
from puzzle_parsers.models import PuzzleData

# Given lines: the part of an edge sampled (clear of the dots at its ends), how far
# across the line a sample looks for ink, and the share of samples that must hit ink
# (dashed edges read 0.02-0.62 on the samples, solid ones 1.0).
_EDGE_SPAN = (0.22, 0.78)
_EDGE_SAMPLES = 40
_EDGE_REACH = 0.04
_SOLID_SHARE = 0.85

# Inside dots: erosion disc diameter (lines are <= ~0.06 cell wide, dots ~0.2-0.26),
# how far from the point surviving ink may sit, and how much must survive (as a share
# of the disc's square; dots leave >= 1.1, lines 0).
_DOT_ERODE = 0.11
_DOT_REACH = 0.08
_DOT_MIN_SURVIVORS = 0.25

# Border dots: where the border is looked for (either side of its grid line), the
# share of a row beside the point that must be ink to count as border, the depths past
# its inner edge where the chord is measured, and the chord a dot needs (dots 0.15-0.21
# on the samples, everything else 0).
_BORDER_SEARCH = 0.12
_BORDER_BESIDE = (0.2, 0.45)
_BORDER_ROW_INK = 0.6
_CHORD_DEPTHS = (0.015, 0.045)
_MIN_CHORD = 0.1


def _ink(gray: NDArray) -> NDArray:
    t, _ = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return gray < t


def _given_lines(ink: NDArray, grid: BoardGrid) -> tuple[list[list[int]], list[list[int]]]:
    H, V, rows, cols = grid.h_lines, grid.v_lines, grid.rows, grid.cols
    reach = max(2, int(round(min(grid.cell_h, grid.cell_w) * _EDGE_REACH)))
    hgt, wid = ink.shape

    def solid(x0: float, y0: float, x1: float, y1: float, horizontal: bool) -> int:
        hits = 0
        for t in np.linspace(*_EDGE_SPAN, _EDGE_SAMPLES):
            x = int(round(x0 + (x1 - x0) * t))
            y = int(round(y0 + (y1 - y0) * t))
            if horizontal:
                win = ink[max(0, y - reach):min(hgt, y + reach + 1), min(x, wid - 1)]
            else:
                win = ink[min(y, hgt - 1), max(0, x - reach):min(wid, x + reach + 1)]
            hits += bool(win.any())
        return int(hits / _EDGE_SAMPLES >= _SOLID_SHARE)

    h = [[solid(V[c], H[r + 1], V[c + 1], H[r + 1], True) for c in range(cols)] for r in range(rows - 1)]
    v = [[solid(V[c + 1], H[r], V[c + 1], H[r + 1], False) for c in range(cols - 1)] for r in range(rows)]
    return h, v


def _inside_dots(ink: NDArray, grid: BoardGrid) -> list[list[int]]:
    cell = min(grid.cell_h, grid.cell_w)
    k = max(3, int(round(cell * _DOT_ERODE))) | 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    eroded = cv2.erode(ink.astype(np.uint8), kernel)
    reach = max(2, int(round(cell * _DOT_REACH)))
    need = _DOT_MIN_SURVIVORS * k * k
    dots = [[0] * (grid.cols + 1) for _ in range(grid.rows + 1)]
    for r in range(1, grid.rows):
        for c in range(1, grid.cols):
            y, x = grid.h_lines[r], grid.v_lines[c]
            if eroded[max(0, y - reach):y + reach + 1, max(0, x - reach):x + reach + 1].sum() >= need:
                dots[r][c] = 1
    return dots


def _run_through(line: NDArray, at: int) -> int:
    """Length of the ink run covering ``line[at]`` (0 on paper)."""
    if not line[at]:
        return 0
    a = at
    while a > 0 and line[a - 1]:
        a -= 1
    b = at
    while b < len(line) - 1 and line[b + 1]:
        b += 1
    return b - a + 1


def _border_chord(ink: NDArray, grid: BoardGrid, r: int, c: int) -> float:
    """Width (in cells) of the ink at border point (r, c), just inside the border."""
    H, V, rows, cols = grid.h_lines, grid.v_lines, grid.rows, grid.cols
    cell = min(grid.cell_h, grid.cell_w)
    # View the board so the border runs along a row and depth grows by `sign`.
    if r == 0:
        view, pos, base, sign = ink, V[c], H[0], 1
    elif r == rows:
        view, pos, base, sign = ink, V[c], H[rows], -1
    elif c == 0:
        view, pos, base, sign = ink.T, H[r], V[0], 1
    else:
        view, pos, base, sign = ink.T, H[r], V[cols], -1
    n, length = view.shape
    a0, a1 = (int(f * cell) for f in _BORDER_BESIDE)
    beside = np.r_[max(0, pos - a1):max(0, pos - a0), min(length, pos + a0):min(length, pos + a1)]
    if beside.size == 0:
        return 0.0
    search = int(_BORDER_SEARCH * cell)
    border_rows = [
        y for y in (base + sign * d for d in range(-search, search + 1))
        if 0 <= y < n and view[y, beside].mean() > _BORDER_ROW_INK
    ]
    inner = (max(border_rows) if sign > 0 else min(border_rows)) if border_rows else base
    chords = []
    for d in np.linspace(*_CHORD_DEPTHS, 4) * cell:
        y = int(round(inner + sign * (1 + d)))
        if not 0 <= y < n:
            continue
        line = view[y]
        chords.append(max(_run_through(line, j) for j in range(max(0, pos - 3), min(length, pos + 4))))
    return float(np.median(chords)) / cell if chords else 0.0


def read_dot_plate(warped_gray: NDArray, grid: BoardGrid) -> DotPlateBoard:
    ink = _ink(warped_gray)
    h, v = _given_lines(ink, grid)
    dots = _inside_dots(ink, grid)
    rows, cols = grid.rows, grid.cols
    for r in range(rows + 1):
        for c in range(cols + 1):
            on_row, on_col = r in (0, rows), c in (0, cols)
            if on_row != on_col and _border_chord(ink, grid, r, c) >= _MIN_CHORD:
                dots[r][c] = 1
    return DotPlateBoard(dots=dots, grids=DotPlateGrids(h=h, v=v))


def _point_lines(board: DotPlateBoard, r: int, c: int) -> int:
    """Lines at grid point (r, c): border sides plus given interior lines."""
    rows, cols = len(board.dots) - 1, len(board.dots[0]) - 1
    h, v = board.grids.h, board.grids.v
    on_row, on_col = r in (0, rows), c in (0, cols)
    lines = (2 if on_row else 0) + (2 if on_col else 0)
    if not on_row:
        lines += (h[r - 1][c - 1] if c > 0 else 0) + (h[r - 1][c] if c < cols else 0)
    if not on_col:
        lines += (v[r - 1][c - 1] if r > 0 else 0) + (v[r][c - 1] if r < rows else 0)
    return lines


class DotPlateParser(PuzzleParser):
    puzzle_type = "dot-plate"
    locates_board = True

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> DotPlateBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> DotPlateBoard:
        with timed("dot plate grid detect"):
            grid = detect_dot_plate(img_array, debug_dir=debug_dir)
        if grid.quad is not None:
            self._board_located(img_array, grid.quad)
        gray = cv2.cvtColor(grid.warped, cv2.COLOR_BGR2GRAY)
        board = read_dot_plate(gray, grid)
        if debug_dir:
            _save_overlay(grid, board, Path(debug_dir) / "02_board.png")
        return board

    def validate(self, data: PuzzleData) -> bool:
        """Shape, given lines that fit, no dot on a corner or with more than 3 lines."""
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = DotPlateBoard(**data.grid)
            rows, cols = len(board.dots) - 1, len(board.dots[0]) - 1
            if rows < 2 or cols < 2:
                return False
            if any(len(row) != cols + 1 or any(x not in (0, 1) for x in row) for row in board.dots):
                return False
            h, v = board.grids.h, board.grids.v
            if len(h) != rows - 1 or any(len(row) != cols or any(x not in (0, 1) for x in row) for row in h):
                return False
            if len(v) != rows or any(len(row) != cols - 1 or any(x not in (0, 1) for x in row) for row in v):
                return False
            for r in range(rows + 1):
                for c in range(cols + 1):
                    if not board.dots[r][c]:
                        continue
                    if r in (0, rows) and c in (0, cols):
                        return False
                    if _point_lines(board, r, c) > 3:
                        return False
            return True
        except Exception:
            return False

    def to_json(self, board: DotPlateBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")


def _save_overlay(grid: BoardGrid, board: DotPlateBoard, path: Path) -> None:
    vis = grid.warped.copy()
    H, V = grid.h_lines, grid.v_lines
    for r, row in enumerate(board.grids.h):
        for c, x in enumerate(row):
            if x:
                cv2.line(vis, (V[c], H[r + 1]), (V[c + 1], H[r + 1]), (0, 0, 255), 5)
    for r, row in enumerate(board.grids.v):
        for c, x in enumerate(row):
            if x:
                cv2.line(vis, (V[c + 1], H[r]), (V[c + 1], H[r + 1]), (0, 0, 255), 5)
    rad = int(min(grid.cell_h, grid.cell_w) * 0.15)
    for r, row in enumerate(board.dots):
        for c, d in enumerate(row):
            if d:
                cv2.circle(vis, (V[c], H[r]), rad, (0, 180, 0), 3)
    cv2.imwrite(str(path), vis)
