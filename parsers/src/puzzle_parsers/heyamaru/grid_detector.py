"""Heyamaru grid detection: Heyawake's board (solid thin cell lines, thick room
walls), found with the shared ``rectify_board`` and ``find_grid_lines``."""
from __future__ import annotations

from pathlib import Path

import cv2
from numpy.typing import NDArray

from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.grid_utils import find_grid_lines, rectify_board


def detect_heyamaru_grid(image: NDArray, debug_dir: str | None = None) -> BoardGrid:
    """Find the board's border, warp it flat and locate its grid lines."""
    debug_path = Path(debug_dir) if debug_dir else None
    if debug_path:
        debug_path.mkdir(parents=True, exist_ok=True)

    board = rectify_board(image)
    warped, border_pts = board.warped, board.quad
    warped_gray = cv2.cvtColor(warped, cv2.COLOR_BGR2GRAY)
    h_lines, v_lines = find_grid_lines(warped_gray)

    if debug_path:
        vis = image.copy()
        cv2.polylines(vis, [border_pts.astype(int)], True, (0, 255, 0), 3)
        cv2.imwrite(str(debug_path / "01_border.png"), vis)
        vis = warped.copy()
        h, w = warped.shape[:2]
        for y in h_lines:
            cv2.line(vis, (0, y), (w, y), (0, 180, 0), 1)
        for x in v_lines:
            cv2.line(vis, (x, 0), (x, h), (180, 0, 0), 1)
        cv2.imwrite(str(debug_path / "02_gridlines.png"), vis)

    return board.to_native(BoardGrid(warped=warped, h_lines=h_lines, v_lines=v_lines, quad=border_pts))
