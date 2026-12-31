from __future__ import annotations

import itertools
import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.arrow_sudoku.arrows import erase_arrows, find_arrows
from puzzle_parsers.arrow_sudoku.grid_detector import SIZE, detect_arrow_sudoku_grid
from puzzle_parsers.arrow_sudoku.models import ArrowSudokuBoard
from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_ocr import read_grid_clues
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.relay_labels import find_relay_labels, grid_boxes

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend


class ArrowSudokuParser(PuzzleParser):
    puzzle_type = "arrow-sudoku"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> ArrowSudokuBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> ArrowSudokuBoard:
        geom = detect_arrow_sudoku_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        arrows = find_arrows(geom)

        # Givens are single digits 1-9, as on a 9x9 sudoku. A ring reads as 0 and a
        # straight run as 1, so the arrows' ink goes first.
        erased = erase_arrows(geom, arrows)
        relay = find_relay_labels(self._ocr, erased, grid_boxes(geom.h_lines, geom.v_lines))
        hints = read_grid_clues(
            self._ocr,
            erased,
            geom.h_lines,
            geom.v_lines,
            allow_multi_digits=False,
            max_value=SIZE,
            relay_labels=relay,
        )

        if debug_dir:
            labels: list[list[str | None]] = [[str(v) if v else None for v in row] for row in hints]
            for i, arrow in enumerate(arrows):
                for j, (r, c) in enumerate(arrow):
                    labels[r][c] = f"{labels[r][c] or ''}{chr(65 + i)}{j}"
            save_cell_labels(geom, labels, Path(debug_dir) / "05_cells.png")
        return ArrowSudokuBoard(hints=hints, arrows=[[list(cell) for cell in arrow] for arrow in arrows])

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = ArrowSudokuBoard(**data.grid)
            if len(board.hints) != SIZE or not all(
                len(row) == SIZE and all(0 <= v <= SIZE for v in row) for row in board.hints
            ):
                return False
            cells = [tuple(cell) for arrow in board.arrows for cell in arrow]
            return (
                len(set(cells)) == len(cells)
                and all(len(cell) == 2 and all(0 <= v < SIZE for v in cell) for cell in cells)
                and all(len(arrow) >= 2 for arrow in board.arrows)
                and all(
                    max(abs(a[0] - b[0]), abs(a[1] - b[1])) == 1
                    for arrow in board.arrows
                    for a, b in itertools.pairwise(arrow)
                )
            )
        except Exception:
            return False

    def to_json(self, board: ArrowSudokuBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
