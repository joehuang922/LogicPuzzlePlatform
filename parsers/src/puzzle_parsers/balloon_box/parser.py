"""Balloon Box (風船箱) parser.

The board: dashed grid, solid border, grey halftone cells and plain number clues
in white cells (see ``grid_detector`` for the grey test). Numbers go through
the shared EasyOCR reader; a balloon can exceed 9 cells, so multi-digit clues
are allowed. A number can't sit on a grey cell, so grey cells are whitened
before OCR.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.balloon_box.grid_detector import detect_balloon_box_grid
from puzzle_parsers.balloon_box.models import BalloonBoxBoard
from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_ocr import read_grid_clues
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

GREY = -1


class BalloonBoxParser(PuzzleParser):
    puzzle_type = "balloon-box"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> BalloonBoxBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> BalloonBoxBoard:
        geom = detect_balloon_box_grid(img_array, debug_dir=debug_dir)
        grid = geom.grid
        self._board_located(img_array, grid.quad)
        gray = cv2.cvtColor(grid.warped, cv2.COLOR_BGR2GRAY)
        # Grey cells hold no number: whiten them so their halftone can't read as one.
        clean = gray.copy()
        h, v = grid.h_lines, grid.v_lines
        for r in range(grid.rows):
            for c in range(grid.cols):
                if geom.grey[r, c]:
                    clean[h[r]:h[r + 1], v[c]:v[c + 1]] = 255
        clues = read_grid_clues(self._ocr, clean, h, v, allow_multi_digits=True)
        cells = [
            [GREY if geom.grey[r, c] else int(clues[r][c] or 0) for c in range(grid.cols)]
            for r in range(grid.rows)
        ]
        if debug_dir:
            labels = [["#" if v == GREY else (str(v) if v else None) for v in row] for row in cells]
            save_cell_labels(grid, labels, Path(debug_dir) / "02_cells.png")
        return BalloonBoxBoard(cells=cells)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = BalloonBoxBoard(**data.grid)
            rows = len(board.cells)
            cols = len(board.cells[0]) if rows > 0 else 0
            if rows < 2 or cols < 2:
                return False
            if any(len(row) != cols or any(x < GREY for x in row) for row in board.cells):
                return False
            # No numbers or no grey cells: no puzzle. Misreads beyond this stay hand-correctable.
            flat = [x for row in board.cells for x in row]
            return any(x > 0 for x in flat) and any(x == GREY for x in flat)
        except Exception:
            return False

    def to_json(self, board: BalloonBoxBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
