"""Three-way Road grid, circle and triangle detection.

A rectangular grid of thin solid lines in a solid border, no rooms, with outlined ▽ cells
and small white, gray and black circles on edge midpoints and interior corners (Kuralin's
circles, printed at ~0.11 of the pitch instead of ~0.18):

1. ``rectify_board`` (which flattens) finds the board. Each photo shows parts of the
   neighbouring puzzles; under puzzle 1 sits the wider puzzle 2, whose side borders the
   shared projection box measures over this board's rows only.
2. ``find_grid_lines`` locates the grid.
3. ``lattice_circles.probe_lattice_circles`` with the small radii finds and colours the
   circles.
4. A cell holds a ▽ when the convex hull of the biggest ink blob in its centre crop (a
   0.15 margin keeps the edge and corner circles out) covers a fifth of the crop and
   reduces to a triangle. On the samples a ▽ covers ~0.5 and an empty cell ~0.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray

from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.grid_utils import find_grid_lines, rectify_board
from puzzle_parsers.lattice_circles import DetectedCircle, probe_lattice_circles
from puzzle_parsers.ring_probe import INK_CONTRAST, SMALL_RADII

# Fraction of the cell trimmed off each side before looking for a ▽.
TRIANGLE_MARGIN = 0.15
# A ▽'s hull covers at least this fraction of the crop.
TRIANGLE_MIN_AREA = 0.2
# Half-size of the colour sample inside a small circle, as a fraction of the pitch.
CIRCLE_DISK = 0.05


@dataclass
class ThreeWayRoadGeometry:
    grid: BoardGrid
    circles: list[DetectedCircle] = field(default_factory=list)
    triangles: list[tuple[int, int]] = field(default_factory=list)


def is_triangle(crop: NDArray) -> bool:
    """Whether a cell's centre crop holds an outlined triangle."""
    if crop.size == 0:
        return False
    paper = float(np.percentile(crop, 85))
    ink = (crop < paper - INK_CONTRAST).astype(np.uint8) * 255
    contours, _ = cv2.findContours(ink, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return False
    hull = max((cv2.convexHull(c) for c in contours), key=cv2.contourArea)
    if cv2.contourArea(hull) < TRIANGLE_MIN_AREA * crop.size:
        return False
    poly = cv2.approxPolyDP(hull, 0.08 * cv2.arcLength(hull, True), True)
    return len(poly) == 3


def find_triangles(gray: NDArray, grid: BoardGrid) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    for r in range(grid.rows):
        for c in range(grid.cols):
            crop = crop_cell(
                gray, grid.h_lines[r], grid.h_lines[r + 1], grid.v_lines[c], grid.v_lines[c + 1],
                margin=TRIANGLE_MARGIN,
            )
            if is_triangle(crop):
                out.append((r, c))
    return out


def detect_three_way_road(image: NDArray, debug_dir: str | None = None) -> ThreeWayRoadGeometry:
    debug_path = Path(debug_dir) if debug_dir else None
    if debug_path:
        debug_path.mkdir(parents=True, exist_ok=True)

    board = rectify_board(image)
    warped_gray = cv2.cvtColor(board.warped, cv2.COLOR_BGR2GRAY)
    h_lines, v_lines = find_grid_lines(warped_gray)
    grid = BoardGrid(warped=board.warped, h_lines=h_lines, v_lines=v_lines, quad=board.quad)
    circles = probe_lattice_circles(warped_gray, grid, radii=SMALL_RADII, disk=CIRCLE_DISK)
    triangles = find_triangles(warped_gray, grid)

    if debug_path:
        vis = image.copy()
        cv2.polylines(vis, [board.quad.astype(int)], True, (0, 255, 0), 3)
        cv2.imwrite(str(debug_path / "01_border.png"), vis)
        vis = board.warped.copy()
        for y in h_lines:
            cv2.line(vis, (0, y), (vis.shape[1], y), (0, 180, 0), 1)
        for x in v_lines:
            cv2.line(vis, (x, 0), (x, vis.shape[0]), (0, 180, 0), 1)
        palette = [(255, 0, 0), (0, 0, 255), (0, 160, 255)]
        for k in circles:
            x, y = grid.point(k.dr, k.dc)
            cv2.circle(vis, (int(x), int(y)), int(0.2 * grid.cell_w), palette[k.color], 3)
        for r, c in triangles:
            x, y = grid.point(2 * r + 1, 2 * c + 1)
            half = int(0.4 * grid.cell_w)
            cv2.rectangle(vis, (int(x) - half, int(y) - half), (int(x) + half, int(y) + half), (200, 0, 200), 3)
        cv2.imwrite(str(debug_path / "02_grid_clues.png"), vis)

    return ThreeWayRoadGeometry(grid=board.to_native(grid), circles=circles, triangles=triangles)
