"""Kinkonkan grid detection.

Solid thin lines, thick room walls and a thick border: ``rectify_board`` (which flattens) and
the shared ``find_grid_lines``. The clues stand outside the border, which the rectified board
leaves out, so ``clue_slots`` warps the photo once more with a strip around the board.
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray

from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.grid_utils import find_grid_lines, rectify_board, warp_to_rectangle

# How far out from the border a clue reaches, in cells. Across a side clue there is room for
# two digits; the next puzzle's clues start about 2.1 cells away.
SLOT_WIDTH = 1.2
SLOT_HEIGHT = 0.85
# Skipped next to the border, so its own line isn't in the crop.
SLOT_GAP = 0.06
_STRIP = 1.3
SIDES = ("top", "right", "bottom", "left")


def detect_kinkonkan_grid(image: NDArray, debug_dir: str | None = None) -> BoardGrid:
    """Detect the Kinkonkan grid: find border, warp, locate grid lines."""
    debug_path = Path(debug_dir) if debug_dir else None
    if debug_path:
        debug_path.mkdir(parents=True, exist_ok=True)

    board = rectify_board(image)
    warped, border_pts = board.warped, board.quad

    if debug_path:
        vis = image.copy()
        cv2.polylines(vis, [border_pts.astype(int)], True, (0, 255, 0), 3)
        cv2.imwrite(str(debug_path / "01_border.png"), vis)
        cv2.imwrite(str(debug_path / "02_warped.png"), warped)

    warped_gray = cv2.cvtColor(warped, cv2.COLOR_BGR2GRAY)
    h_lines, v_lines = find_grid_lines(warped_gray)

    if debug_path:
        warp_h, warp_w = warped.shape[:2]
        vis = warped.copy()
        for y in h_lines:
            cv2.line(vis, (0, y), (warp_w, y), (0, 180, 0), 1)
        for x in v_lines:
            cv2.line(vis, (x, 0), (x, warp_h), (180, 0, 0), 1)
        cv2.imwrite(str(debug_path / "03_gridlines.png"), vis)

    return board.to_native(BoardGrid(warped=warped, h_lines=h_lines, v_lines=v_lines, quad=border_pts))


def clue_slots(image: NDArray, grid: BoardGrid) -> dict[str, list[NDArray]]:
    """A gray crop of each place outside the border where a clue can stand, by side."""
    gray = image if image.ndim == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    rows, cols = grid.rows, grid.cols
    # The board's corners in cells, then the corners of the strip around it in the photo.
    board = np.float32([[0, 0], [cols, 0], [cols, rows], [0, rows]])
    out = np.float32([[-_STRIP, -_STRIP], [cols + _STRIP, -_STRIP], [cols + _STRIP, rows + _STRIP], [-_STRIP, rows + _STRIP]])
    to_photo = cv2.getPerspectiveTransform(board, np.float32(grid.quad))
    quad = cv2.perspectiveTransform(out[None], to_photo)[0]
    # A strip that runs off the photo is white there, not black.
    pad = int(max(0, -quad.min(), (quad.max(axis=0) - [gray.shape[1], gray.shape[0]]).max())) + 2
    padded = cv2.copyMakeBorder(gray, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=255)
    strip, width, height = warp_to_rectangle(padded, np.float32(quad + pad))
    sx, sy = width / (cols + 2 * _STRIP), height / (rows + 2 * _STRIP)

    def crop(top: float, bottom: float, left: float, right: float) -> NDArray:
        ys = [int(round((y + _STRIP) * sy)) for y in (top, bottom)]
        xs = [int(round((x + _STRIP) * sx)) for x in (left, right)]
        return crop_cell(strip, *ys, *xs, margin=0)

    return {
        "top": [crop(-SLOT_HEIGHT, -SLOT_GAP, c, c + 1) for c in range(cols)],
        "right": [crop(r, r + 1, cols + SLOT_GAP, cols + SLOT_WIDTH) for r in range(rows)],
        "bottom": [crop(rows + SLOT_GAP, rows + SLOT_HEIGHT, c, c + 1) for c in range(cols)],
        "left": [crop(r, r + 1, -SLOT_WIDTH, -SLOT_GAP) for r in range(rows)],
    }
