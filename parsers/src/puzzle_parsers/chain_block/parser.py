from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_fill import is_filled
from puzzle_parsers.cell_ocr import CELL_MARGIN_X, QUESTION_MARK, crop_cell, read_cells
from puzzle_parsers.chain_block.grid_detector import detect_chain_block_grid
from puzzle_parsers.chain_block.models import ChainBlockBoard
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

# Canon value of a '?' clue.
QUESTION = -1
# Fraction of the cell trimmed off each side for the black-cell test.
_FILL_MARGIN = 0.2
# The OCR crop (y, x): a '?' reaches lower than a digit, and the shared 15% top and
# bottom trim cuts its dot, which then reads as a grid-line nick and the '?' as a 2.
_CLUE_MARGIN = (0.06, CELL_MARGIN_X)


class ChainBlockParser(PuzzleParser):
    puzzle_type = "chain-block"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> ChainBlockBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> ChainBlockBoard:
        geom = detect_chain_block_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)
        h, v = geom.h_lines, geom.v_lines
        rows, cols = len(h) - 1, len(v) - 1

        # Every clue cell is solid black; every other cell is white and empty.
        black = [
            (r, c)
            for r in range(rows)
            for c in range(cols)
            if is_filled(crop_cell(gray, h[r], h[r + 1], v[c], v[c + 1], margin=_FILL_MARGIN))
        ]
        cells = [[0] * cols for _ in range(rows)]
        if black:
            # White glyph on black: invert to dark-on-light for the shared OCR.
            crops = [
                cv2.bitwise_not(crop_cell(gray, h[r], h[r + 1], v[c], v[c + 1], margin=_CLUE_MARGIN))
                for r, c in black
            ]
            values = read_cells(self._ocr, [crops], allow_multi_digits=True, allow_question=True)[0]
            for (r, c), val in zip(black, values):
                # A black cell is always a clue; '?' is the one glyph that isn't a digit,
                # so a black cell that reads nothing is taken for one too.
                cells[r][c] = QUESTION if val == QUESTION_MARK or val <= 0 else val

        if debug_dir:
            save_cell_labels(
                geom,
                [["?" if v == QUESTION else str(v) if v else None for v in row] for row in cells],
                Path(debug_dir) / "04_cells.png",
            )
        return ChainBlockBoard(cells=cells)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = ChainBlockBoard(**data.grid)
            rows = len(board.cells)
            cols = len(board.cells[0]) if rows > 0 else 0
            if rows < 2 or cols < 2:
                return False
            if any(len(row) != cols or any(v < QUESTION for v in row) for row in board.cells):
                return False
            # No clues: no puzzle. OCR misses beyond this stay hand-correctable.
            return any(v != 0 for row in board.cells for v in row)
        except Exception:
            return False

    def to_json(self, board: ChainBlockBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")

