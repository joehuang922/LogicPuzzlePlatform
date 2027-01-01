from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.middle_loop.grid_detector import detect_middle_loop_grid
from puzzle_parsers.middle_loop.models import MiddleLoopBoard, MiddleLoopDot
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.ring_probe import fill_ratio

# A dot is ~0.35 of a cell across, so the sampled square stays inside it even when the dot is
# a little off its place; nothing else printed fills it.
DOT_SAMPLE = 0.08
DOT_MAX_RATIO = 0.5


class MiddleLoopParser(PuzzleParser):
    puzzle_type = "middle-loop"
    locates_board = True

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> MiddleLoopBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> MiddleLoopBoard:
        grid = detect_middle_loop_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, grid.quad)
        dots = [MiddleLoopDot(dr=dr, dc=dc) for dr, dc in _places(grid.cols, grid.rows) if dot_ratio(grid, dr, dc) < DOT_MAX_RATIO]

        if debug_dir:
            vis = grid.warped.copy()
            for dot in dots:
                x, y = grid.point(dot.dr, dot.dc)
                cv2.circle(vis, (round(x), round(y)), round(0.25 * grid.cell_w), (0, 0, 255), 3)
            cv2.imwrite(str(Path(debug_dir) / "04_dots.png"), vis)
        return MiddleLoopBoard(width=grid.cols, height=grid.rows, dots=dots)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = MiddleLoopBoard(**data.grid)
        except Exception:
            return False
        # No dots: no puzzle. Misreads beyond this stay hand-correctable.
        if board.width < 2 or board.height < 2 or not board.dots:
            return False
        at = [(dot.dr, dot.dc) for dot in board.dots]
        return len(set(at)) == len(at) and set(at) <= set(_places(board.width, board.height))


def _places(width: int, height: int) -> list[tuple[int, int]]:
    """Where a dot can be: the cells' centres and the middles of the lines between them."""
    return [(dr, dc) for dr in range(1, 2 * height) for dc in range(1, 2 * width) if dr % 2 or dc % 2]


def dot_ratio(grid: BoardGrid, dr: int, dc: int) -> float:
    """Brightness at a place for a dot, over the paper's: ~1 when empty, ~0.2 on a dot."""
    x, y = grid.point(dr, dc)
    return fill_ratio(grid.warped_gray, x, y, min(grid.cell_w, grid.cell_h), DOT_SAMPLE)
