from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_ocr import read_grid_clues
from puzzle_parsers.sukoro.grid_detector import detect_sukoro_grid
from puzzle_parsers.sukoro.models import SukoroBoard
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend


class SukoroParser(PuzzleParser):
    puzzle_type = "sukoro"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> SukoroBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> SukoroBoard:
        geom = detect_sukoro_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)
        # Givens are 1-4 by rule.
        cells = read_grid_clues(
            self._ocr, gray, geom.h_lines, geom.v_lines, allow_multi_digits=False, max_value=4
        )

        if debug_dir:
            save_cell_labels(
                geom,
                [[str(n) if n else None for n in row] for row in cells],
                Path(debug_dir) / "04_cells.png",
            )
        return SukoroBoard(cells=cells)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = SukoroBoard(**data.grid)
            rows = len(board.cells)
            cols = len(board.cells[0]) if rows > 0 else 0
            if rows < 2 or cols < 2:
                return False
            if any(len(row) != cols or any(not 0 <= v <= 4 for v in row) for row in board.cells):
                return False
            # No givens: no puzzle. OCR misses beyond this stay hand-correctable.
            return any(v != 0 for row in board.cells for v in row)
        except Exception:
            return False

    def to_json(self, board: SukoroBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
