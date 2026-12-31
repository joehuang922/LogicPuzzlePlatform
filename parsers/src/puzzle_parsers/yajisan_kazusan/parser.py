from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_classify import (
    DirectedInteger,
    DirectedIntegerTarget,
    Integer,
    IntegerTarget,
    classify_cells,
)
from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import CellRecognizer, GeminiRecognizer
from puzzle_parsers.yajisan_kazusan.grid_detector import detect_yajisan_kazusan_grid
from puzzle_parsers.yajisan_kazusan.models import YajisanKazusanBoard, YajisanKazusanClue

_DIRECTIONS = ("up", "down", "left", "right")


class YajisanKazusanParser(PuzzleParser):
    puzzle_type = "yajisan-kazusan"
    locates_board = True

    def __init__(self, recognizer: CellRecognizer | None = None, **kwargs) -> None:
        self._recognizer = recognizer or GeminiRecognizer(**kwargs)

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> YajisanKazusanBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> YajisanKazusanBoard:
        geom = detect_yajisan_kazusan_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)
        h, v = geom.h_lines, geom.v_lines
        # Full cells: the arrows reach almost to the grid lines.
        crops = [
            [crop_cell(gray, h[r], h[r + 1], v[c], v[c + 1], margin=0) for c in range(len(v) - 1)]
            for r in range(len(h) - 1)
        ]
        read = classify_cells(self._recognizer, crops, [DirectedIntegerTarget(), IntegerTarget()])
        cells = [[_clue(cell) for cell in row] for row in read]

        if debug_dir:
            save_cell_labels(
                geom,
                [[f"{x.num}{x.dir[0]}" if x else None for x in row] for row in cells],
                Path(debug_dir) / "04_cells.png",
            )
        return YajisanKazusanBoard(cells=cells)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = YajisanKazusanBoard(**data.grid)
        except Exception:
            return False
        rows = len(board.cells)
        cols = len(board.cells[0]) if rows else 0
        if rows < 2 or cols < 2 or any(len(row) != cols for row in board.cells):
            return False
        # No clues: no puzzle. Misreads beyond this stay hand-correctable.
        return any(clue for row in board.cells for clue in row)


def _clue(cell) -> YajisanKazusanClue | None:
    """The clue read off one cell. A number whose arrow wasn't read points right: the clue is
    kept and the editor fixes its direction."""
    if not isinstance(cell, (DirectedInteger, Integer)):
        return None
    direction = getattr(cell, "direction", None)
    return YajisanKazusanClue(dir=direction if direction in _DIRECTIONS else "right", num=cell.value)
