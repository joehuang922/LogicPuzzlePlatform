"""Heyamaru parser.

The board is Heyawake's: rectangular rooms drawn with thick walls, a number in a
room's top-left cell. Rooms and clues are read the Heyawake way (walls flood-filled
into rooms, each snapped to its bounding box; a digit read anywhere in a room is that
room's clue). Only the clue's meaning differs: it totals the room's circles (○ 1,
◎ 2), so it may reach twice the room's cells.
"""
from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.grid_utils import classify_border_thickness
from puzzle_parsers.heyamaru.grid_detector import detect_heyamaru_grid
from puzzle_parsers.heyamaru.models import HeyamaruBoard, HeyamaruRoom
from puzzle_parsers.heyawake.parser import HeyawakeParser
from puzzle_parsers.models import PuzzleData

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend


class HeyamaruParser(HeyawakeParser):
    puzzle_type = "heyamaru"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        super().__init__(ocr_backend=ocr_backend)

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> HeyamaruBoard:  # type: ignore[override]
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> HeyamaruBoard:  # type: ignore[override]
        geom = detect_heyamaru_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        warped_gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)
        h_borders, v_borders = classify_border_thickness(warped_gray, geom, debug_dir=debug_dir)
        rooms = self._build_rooms(geom, h_borders, v_borders)
        self._attach_clues(rooms, self._read_clues(warped_gray, geom))
        return HeyamaruBoard(
            width=geom.cols,
            height=geom.rows,
            rooms=[HeyamaruRoom(**room.model_dump()) for room in rooms],
        )

    def validate(self, data: PuzzleData) -> bool:
        """Rooms tile the grid exactly, and each clue is 0 to twice its room's cells."""
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = HeyamaruBoard(**data.grid)
        except Exception:
            return False
        if board.width < 1 or board.height < 1 or not board.rooms:
            return False
        covered = [[0] * board.width for _ in range(board.height)]
        for room in board.rooms:
            if room.w < 1 or room.h < 1 or room.r < 0 or room.c < 0:
                return False
            if room.r + room.h > board.height or room.c + room.w > board.width:
                return False
            if room.clue is not None and not 0 <= room.clue <= 2 * room.w * room.h:
                return False
            for r in range(room.r, room.r + room.h):
                for c in range(room.c, room.c + room.w):
                    covered[r][c] += 1
        return all(v == 1 for row in covered for v in row)
