"""Framed sudoku grid detection.

A standard 9x9 sudoku (thin solid cell lines, thick 3x3 box lines) whose
cages are outlined by thin dashed lines inset inside their cells. Samples are
phone photos of a magazine page that also show neighbouring boards' edges,
the previous board's last rows and the next question's header;
``rectify_board`` picks the one complete bordered grid and
``find_grid_lines`` fits the lattice.
"""
from __future__ import annotations

from pathlib import Path

import cv2
from numpy.typing import NDArray

from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.grid_utils import find_grid_lines, rectify_board

SIZE = 9


def detect_framed_sudoku_grid(image: NDArray, debug_dir: str | None = None) -> BoardGrid:
    """Detect the 9x9 grid: find border, warp, locate grid lines."""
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
    rows, cols = len(h_lines) - 1, len(v_lines) - 1
    if (rows, cols) != (SIZE, SIZE):
        raise ValueError(f"Framed sudoku board must be 9x9; found {rows}x{cols} cells")

    if debug_path:
        warp_h, warp_w = warped.shape[:2]
        vis = warped.copy()
        for y in h_lines:
            cv2.line(vis, (0, y), (warp_w, y), (0, 180, 0), 1)
        for x in v_lines:
            cv2.line(vis, (x, 0), (x, warp_h), (180, 0, 0), 1)
        cv2.imwrite(str(debug_path / "03_gridlines.png"), vis)

    return board.to_native(BoardGrid(warped=warped, h_lines=h_lines, v_lines=v_lines, quad=border_pts))
