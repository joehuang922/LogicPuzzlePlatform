"""Fake Arrow parser: walls by the shared thickness classifier, arrows by Gemini.

Arrows are symbols EasyOCR can't represent, so per CLAUDE.md every cell goes to
``cell_classify.classify_cells`` with a ``SymbolTarget`` whose codes are the canon's arrow
codes (1 up, 2 right, 3 down, 4 left), as L-Ring; the shared empty-cell test drops blank
cells. The printed arrows are white with a black outline.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser, timed
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_classify import Symbol, SymbolTarget, classify_cells
from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.country_road.parser import room_ids
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.fake_arrow.grid_detector import detect_fake_arrow
from puzzle_parsers.fake_arrow.models import FakeArrowBoard, FakeArrowGrids
from puzzle_parsers.grid_utils import classify_border_thickness
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import CellRecognizer, GeminiRecognizer

EMPTY = 0
ARROW_CODES = {
    1: "outlined white block arrow pointing up",
    2: "outlined white block arrow pointing right",
    3: "outlined white block arrow pointing down",
    4: "outlined white block arrow pointing left",
}
_ARROWS = SymbolTarget(ARROW_CODES)
_GLYPH = {1: "^", 2: ">", 3: "v", 4: "<"}


class FakeArrowParser(PuzzleParser):
    puzzle_type = "fake-arrow"
    locates_board = True

    def __init__(self, recognizer: CellRecognizer | None = None, **kwargs) -> None:
        self._recognizer = recognizer or GeminiRecognizer(**kwargs)

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> FakeArrowBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> FakeArrowBoard:
        with timed("fake arrow grid detect"):
            grid = detect_fake_arrow(img_array, debug_dir=debug_dir)
        if grid.quad is not None:
            self._board_located(img_array, grid.quad)
        gray = cv2.cvtColor(grid.warped, cv2.COLOR_BGR2GRAY)
        h_walls, v_walls = classify_border_thickness(gray, grid, debug_dir=debug_dir)
        with timed("fake arrow arrow reads"):
            cells = self._classify_arrows(gray, grid)
        if debug_dir:
            save_cell_labels(
                grid, [[_GLYPH.get(v) for v in row] for row in cells], Path(debug_dir) / "03_arrows.png"
            )
        return FakeArrowBoard(cells=cells, grids=FakeArrowGrids(h=h_walls, v=v_walls))

    def _classify_arrows(self, warped_gray: np.ndarray, grid: BoardGrid) -> list[list[int]]:
        crops = [
            [
                crop_cell(
                    warped_gray, grid.h_lines[r], grid.h_lines[r + 1],
                    grid.v_lines[c], grid.v_lines[c + 1], margin=0.1,
                )
                for c in range(grid.cols)
            ]
            for r in range(grid.rows)
        ]
        read = classify_cells(self._recognizer, crops, [_ARROWS])
        return [
            [cls.code if isinstance(cls, Symbol) and cls.code in ARROW_CODES else EMPTY for cls in row]
            for row in read
        ]

    def validate(self, data: PuzzleData) -> bool:
        """Shape, arrow codes, walls that close off rooms, an arrow in every room."""
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = FakeArrowBoard(**data.grid)
            cells = board.cells
            rows = len(cells)
            cols = len(cells[0]) if rows else 0
            allowed = {EMPTY, *ARROW_CODES}
            if rows < 2 or cols < 2 or any(len(row) != cols or any(x not in allowed for x in row) for row in cells):
                return False
            h, v = board.grids.h, board.grids.v
            if len(h) != rows - 1 or any(len(row) != cols or any(x not in (0, 1) for x in row) for row in h):
                return False
            if len(v) != rows or any(len(row) != cols - 1 or any(x not in (0, 1) for x in row) for row in v):
                return False
            ids = room_ids(rows, cols, h, v)
            for r in range(rows):
                for c in range(cols):
                    if r < rows - 1 and h[r][c] == 1 and ids[r][c] == ids[r + 1][c]:
                        return False
                    if c < cols - 1 and v[r][c] == 1 and ids[r][c] == ids[r][c + 1]:
                        return False
            armed = {ids[r][c] for r in range(rows) for c in range(cols) if cells[r][c] != EMPTY}
            return all(ids[r][c] in armed for r in range(rows) for c in range(cols))
        except Exception:
            return False

    def to_json(self, board: FakeArrowBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
