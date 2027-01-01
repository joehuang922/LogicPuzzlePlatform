"""Dotchi Loop parser: walls by the shared thickness classifier, circles by the shared ring
probe at each cell's centre. No OCR."""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.country_road.models import CountryRoadGrids
from puzzle_parsers.country_road.parser import room_ids
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.dotchi_loop.grid_detector import detect_dotchi_loop_grid
from puzzle_parsers.dotchi_loop.models import DotchiLoopBoard
from puzzle_parsers.grid_utils import classify_border_thickness
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.ring_probe import RING_SUPPORT, Ring, fill_ratio, probe_ring

# The circles are ~0.76 of a cell across, white ones measured at the middle of the outline.
CIRCLE_RADII = (0.34, 0.36, 0.38, 0.40)
# Brightness in the middle over the paper's: ~1 in a white circle, ~0.3 in a black one.
BLACK_MAX_RATIO = 0.6


class DotchiLoopParser(PuzzleParser):
    puzzle_type = "dotchi-loop"
    locates_board = True

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> DotchiLoopBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> DotchiLoopBoard:
        grid = detect_dotchi_loop_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, grid.quad)
        h_walls, v_walls = classify_border_thickness(grid.warped_gray, grid, debug_dir=debug_dir)
        cells = [[read_circle(grid, r, c) for c in range(grid.cols)] for r in range(grid.rows)]

        if debug_dir:
            labels = [[(None, "W", "B")[x] for x in row] for row in cells]
            save_cell_labels(grid, labels, Path(debug_dir) / "04_circles.png")
        return DotchiLoopBoard(cells=cells, grids=CountryRoadGrids(h=h_walls, v=v_walls))

    def validate(self, data: PuzzleData) -> bool:
        """Shape, walls that close off rooms, and a white circle to solve for."""
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = DotchiLoopBoard(**data.grid)
        except Exception:
            return False
        cells, h, v = board.cells, board.grids.h, board.grids.v
        rows, cols = len(cells), len(cells[0]) if cells else 0

        def fits(grid: list[list[int]], height: int, width: int, top: int) -> bool:
            return len(grid) == height and all(len(row) == width and all(0 <= x <= top for x in row) for row in grid)

        if rows < 2 or cols < 2 or not (fits(cells, rows, cols, 2) and fits(h, rows - 1, cols, 1) and fits(v, rows, cols - 1, 1)):
            return False
        ids = room_ids(rows, cols, h, v)
        dangling = any(h[r][c] and ids[r][c] == ids[r + 1][c] for r in range(rows - 1) for c in range(cols)) or any(
            v[r][c] and ids[r][c] == ids[r][c + 1] for r in range(rows) for c in range(cols - 1)
        )
        return not dangling and any(1 in row for row in cells)


def probe_circle(grid: BoardGrid, r: int, c: int) -> tuple[Ring, float]:
    """The best circle outline in a cell, and how bright its middle is over the paper."""
    pitch = min(grid.cell_w, grid.cell_h)
    ring = probe_ring(grid.warped_gray, *grid.point(2 * r + 1, 2 * c + 1), pitch, CIRCLE_RADII)
    return ring, fill_ratio(grid.warped_gray, ring.cx, ring.cy, pitch)


def read_circle(grid: BoardGrid, r: int, c: int) -> int:
    """0 = no circle, 1 = white, 2 = black."""
    ring, middle = probe_circle(grid, r, c)
    if ring.support < RING_SUPPORT:
        return 0
    return 2 if middle < BLACK_MAX_RATIO else 1
