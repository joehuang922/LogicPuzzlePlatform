"""Number Skeleton (Nansuke) grid detection: a plain rectangular grid with solid
lines, white cells and black blocks.

The board is found, flattened and warped by the shared ``rectify_board``; the
lines by ``find_grid_lines``. A square is a block when the centre of its crop is
dark. The cut sits midway between the two brightness clusters of all squares,
so a grey fold shadow or a dim photo still splits white from black.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray

from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.grid_utils import find_grid_lines, rectify_board

# Fraction of a cell trimmed off each side before measuring its brightness.
FILL_MARGIN = 0.25
# Brightness clusters closer than this are one class: a board with no blocks.
MIN_CONTRAST = 60.0


@dataclass
class NumberSkeletonGeometry:
    cells: list[list[int]]
    # Source-image corners of the board (TL, TR, BR, BL).
    quad: NDArray


def split_dark(values: NDArray) -> NDArray:
    """True where a value is in the dark cluster (two-means over 1-D values)."""
    lo, hi = float(values.min()), float(values.max())
    if hi - lo < MIN_CONTRAST:
        return np.zeros(values.shape, dtype=bool)
    cut = (lo + hi) / 2
    for _ in range(20):
        dark, light = values[values <= cut], values[values > cut]
        if len(dark) == 0 or len(light) == 0:
            break
        new = (float(dark.mean()) + float(light.mean())) / 2
        if abs(new - cut) < 0.5:
            cut = new
            break
        cut = new
    return values <= cut


def detect_number_skeleton_grid(image: NDArray, debug_dir: str | None = None) -> NumberSkeletonGeometry:
    debug_path = Path(debug_dir) if debug_dir else None
    if debug_path:
        debug_path.mkdir(parents=True, exist_ok=True)

    board = rectify_board(image)
    warped_gray = cv2.cvtColor(board.warped, cv2.COLOR_BGR2GRAY)
    h_lines, v_lines = find_grid_lines(warped_gray)
    rows, cols = len(h_lines) - 1, len(v_lines) - 1
    if rows < 1 or cols < 1:
        raise ValueError("Number Skeleton: no grid found")

    means = np.array([
        [float(crop_cell(warped_gray, h_lines[r], h_lines[r + 1], v_lines[c], v_lines[c + 1], margin=FILL_MARGIN).mean())
         for c in range(cols)]
        for r in range(rows)
    ])
    dark = split_dark(means)
    cells = [[0 if dark[r, c] else 1 for c in range(cols)] for r in range(rows)]

    if debug_path:
        vis = board.warped.copy()
        for y in h_lines:
            cv2.line(vis, (0, y), (vis.shape[1], y), (0, 180, 0), 1)
        for x in v_lines:
            cv2.line(vis, (x, 0), (x, vis.shape[0]), (180, 0, 0), 1)
        for r in range(rows):
            for c in range(cols):
                cy, cx = (h_lines[r] + h_lines[r + 1]) // 2, (v_lines[c] + v_lines[c + 1]) // 2
                color = (0, 0, 255) if cells[r][c] == 0 else (0, 200, 0)
                cv2.circle(vis, (cx, cy), 6, color, -1)
        cv2.imwrite(str(debug_path / "01_cells.png"), vis)

    return NumberSkeletonGeometry(cells=cells, quad=board.quad)
