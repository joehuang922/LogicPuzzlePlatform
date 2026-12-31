from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_ocr import read_grid_clues
from puzzle_parsers.relay_labels import find_relay_labels, grid_boxes
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.diagonal_sudoku.grid_detector import SIZE, detect_diagonal_sudoku_grid
from puzzle_parsers.diagonal_sudoku.models import DiagonalSudokuBoard
from puzzle_parsers.models import PuzzleData

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend


class DiagonalSudokuParser(PuzzleParser):
    puzzle_type = "diagonal-sudoku"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> DiagonalSudokuBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> DiagonalSudokuBoard:
        geom = detect_diagonal_sudoku_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)

        # Givens are single digits 1-9, as on a 9x9 sudoku. The dotted diagonals are
        # left to the shared empty-cell test.
        relay = find_relay_labels(self._ocr, gray, grid_boxes(geom.h_lines, geom.v_lines))
        hints = read_grid_clues(
            self._ocr, gray, geom.h_lines, geom.v_lines, allow_multi_digits=False, max_value=SIZE,
            relay_labels=relay,
        )

        if debug_dir:
            save_cell_labels(
                geom,
                [[str(v) if v else None for v in row] for row in hints],
                Path(debug_dir) / "05_cells.png",
            )
        return DiagonalSudokuBoard(hints=hints)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = DiagonalSudokuBoard(**data.grid)
            return len(board.hints) == SIZE and all(
                len(row) == SIZE and all(0 <= v <= SIZE for v in row) for row in board.hints
            )
        except Exception:
            return False

    def to_json(self, board: DiagonalSudokuBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
