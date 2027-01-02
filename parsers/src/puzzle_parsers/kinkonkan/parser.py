"""Kinkonkan parser: walls by the shared thickness classifier, clues by Gemini.

A clue is a letter with a number ("A2"), which EasyOCR's digit reader can't represent, so the
slots outside the border go to ``cell_classify.classify_cells`` with a ``LetteredIntegerTarget``.
Every letter is printed twice with one number, so a misread nearly always leaves a letter
without its twin: the review editor lists that as a format problem. Nothing is guessed here.
"""
from __future__ import annotations

from collections import Counter
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_classify import LetteredInteger, LetteredIntegerTarget, classify_cells
from puzzle_parsers.country_road.models import CountryRoadGrids
from puzzle_parsers.country_road.parser import room_ids
from puzzle_parsers.grid_utils import classify_border_thickness
from puzzle_parsers.kinkonkan.grid_detector import SIDES, clue_slots, detect_kinkonkan_grid
from puzzle_parsers.kinkonkan.models import KinkonkanBoard, KinkonkanClues
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import CellRecognizer, GeminiRecognizer


class KinkonkanParser(PuzzleParser):
    puzzle_type = "kinkonkan"
    locates_board = True

    def __init__(self, recognizer: CellRecognizer | None = None, **kwargs) -> None:
        self._recognizer = recognizer or GeminiRecognizer(**kwargs)

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> KinkonkanBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> KinkonkanBoard:
        grid = detect_kinkonkan_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, grid.quad)
        h_walls, v_walls = classify_border_thickness(grid.warped_gray, grid, debug_dir=debug_dir)
        return KinkonkanBoard(
            grids=CountryRoadGrids(h=h_walls, v=v_walls),
            clues=self._read_clues(img_array, grid),
        )

    def _read_clues(self, img_array: np.ndarray, grid: BoardGrid) -> KinkonkanClues:
        slots = clue_slots(img_array, grid)
        # One row of crops per side, filled up with blank ones to the same length.
        length = max(grid.rows, grid.cols)
        blank = np.full((8, 8), 255, dtype=np.uint8)
        crops = [slots[side] + [blank] * (length - len(slots[side])) for side in SIDES]
        reads = classify_cells(self._recognizer, crops, [LetteredIntegerTarget()])
        return KinkonkanClues(
            **{side: [_clue(read) for read in row[: len(slots[side])]] for side, row in zip(SIDES, reads)}
        )

    def validate(self, data: PuzzleData) -> bool:
        """Shape, walls that close off rooms, and every letter twice with one number."""
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = KinkonkanBoard(**data.grid)
        except Exception:
            return False
        clues, h, v = board.clues, board.grids.h, board.grids.v
        rows, cols = len(clues.left), len(clues.top)

        def fits(grid: list[list[int]], height: int, width: int) -> bool:
            return len(grid) == height and all(len(row) == width and all(x in (0, 1) for x in row) for row in grid)

        if rows < 2 or cols < 2 or len(clues.right) != rows or len(clues.bottom) != cols:
            return False
        if not (fits(h, rows - 1, cols) and fits(v, rows, cols - 1)):
            return False
        ids = room_ids(rows, cols, h, v)
        if any(h[r][c] and ids[r][c] == ids[r + 1][c] for r in range(rows - 1) for c in range(cols)) or any(
            v[r][c] and ids[r][c] == ids[r][c + 1] for r in range(rows) for c in range(cols - 1)
        ):
            return False
        found = Counter(clue for side in SIDES for clue in getattr(clues, side) if clue)
        letters = {clue[0] for clue in found}
        return bool(found) and len(letters) == len(found) and all(n == 2 for n in found.values())


def _clue(read: object) -> str:
    if not isinstance(read, LetteredInteger) or not read.letter or read.value > 99:
        return ""
    return f"{read.letter}{read.value}"
