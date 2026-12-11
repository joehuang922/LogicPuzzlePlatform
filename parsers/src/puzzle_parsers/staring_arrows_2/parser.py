"""Staring Arrows 2 parser: black and white cells, white numbers 0-4 on black cells.

Akari's board: each cell is black or white by its fill (``cell_fill.is_filled``), and a
black cell's white digit is read on the inverted crop with EasyOCR through the shared
``cell_ocr.read_cells`` (single digits, 0 allowed, at most 4). A black cell with nothing
readable is a plain black cell (5).
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser, timed
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_fill import is_filled
from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.staring_arrows_2.grid_detector import detect_staring_arrows_2
from puzzle_parsers.staring_arrows_2.models import StaringArrows2Board

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

# The share of a cell's side cropped off each edge before the fill test, clear of the
# grid lines.
_FILL_MARGIN = 0.2

_NEIGHBOURS = ((-1, 0), (1, 0), (0, -1), (0, 1))


def read_cells_grid(gray: NDArray, grid: BoardGrid, ocr: OcrBackend | None) -> list[list[int]]:
    H, V = grid.h_lines, grid.v_lines
    cells = [[-1] * grid.cols for _ in range(grid.rows)]
    black: list[tuple[int, int]] = []
    for r in range(grid.rows):
        for c in range(grid.cols):
            if is_filled(crop_cell(gray, H[r], H[r + 1], V[c], V[c + 1], margin=_FILL_MARGIN)):
                cells[r][c] = 5
                black.append((r, c))
    if black:
        # White digits on black: the crops are inverted to dark-on-light.
        crops = [cv2.bitwise_not(crop_cell(gray, H[r], H[r + 1], V[c], V[c + 1])) for r, c in black]
        values = read_cells(ocr, [crops], allow_multi_digits=False, allow_zero=True, max_value=4)[0]
        for (r, c), val in zip(black, values):
            cells[r][c] = val if val >= 0 else 5
    return cells


class StaringArrows2Parser(PuzzleParser):
    puzzle_type = "staring-arrows-2"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> StaringArrows2Board:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> StaringArrows2Board:
        with timed("staring arrows 2 grid detect"):
            grid = detect_staring_arrows_2(img_array, debug_dir=debug_dir)
        if grid.quad is not None:
            self._board_located(img_array, grid.quad)
        gray = cv2.cvtColor(grid.warped, cv2.COLOR_BGR2GRAY)
        board = StaringArrows2Board(cells=read_cells_grid(gray, grid, self._ocr))
        if debug_dir:
            _save_overlay(grid, board, Path(debug_dir) / "02_board.png")
        return board

    def validate(self, data: PuzzleData) -> bool:
        """A rectangular grid of -1..5, at least 2x2, no number above its white neighbours."""
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            cells = StaringArrows2Board(**data.grid).cells
            rows, cols = len(cells), len(cells[0])
            if rows < 2 or cols < 2 or any(len(row) != cols for row in cells):
                return False
            for r in range(rows):
                for c in range(cols):
                    v = cells[r][c]
                    if not -1 <= v <= 5:
                        return False
                    if 0 <= v <= 4:
                        white = sum(
                            1 for dr, dc in _NEIGHBOURS
                            if 0 <= r + dr < rows and 0 <= c + dc < cols and cells[r + dr][c + dc] == -1
                        )
                        if v > white:
                            return False
            return True
        except Exception:
            return False

    def to_json(self, board: StaringArrows2Board, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")


def _save_overlay(grid: BoardGrid, board: StaringArrows2Board, path: Path) -> None:
    vis = grid.warped.copy()
    H, V = grid.h_lines, grid.v_lines
    for r, row in enumerate(board.cells):
        for c, v in enumerate(row):
            if v == -1:
                continue
            cv2.rectangle(vis, (V[c] + 4, H[r] + 4), (V[c + 1] - 4, H[r + 1] - 4), (0, 180, 0), 2)
            label = "#" if v == 5 else str(v)
            cv2.putText(vis, label, (V[c] + 6, H[r + 1] - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2)
    cv2.imwrite(str(path), vis)
