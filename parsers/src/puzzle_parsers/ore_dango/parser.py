"""Ore Dango parser: circles on an implicit lattice, lines between them, numbers by EasyOCR.

``grid_detector`` finds the circles, their lattice coordinates and the lines.
A circle's number is a plain dark digit inside its ring (0 is a clue); the crop
is the ring's interior with everything outside the interior's disc blanked to
white, so neither the ring nor a line ending on it reaches the OCR.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.ore_dango.grid_detector import OreDangoGeometry, detect_ore_dango
from puzzle_parsers.ore_dango.models import OreDangoBoard

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

NO_CLUE = -1
# Digit crop: half-side and kept disc, as fractions of the interior radius.
CROP_HALF = 0.95
KEEP_DISC = 0.88


class OreDangoParser(PuzzleParser):
    puzzle_type = "ore-dango"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> OreDangoBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> OreDangoBoard:
        geom = detect_ore_dango(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(img_array, cv2.COLOR_BGR2GRAY)
        circles = [[0] * geom.cols for _ in range(geom.rows)]
        for c in geom.circles:
            circles[c.row][c.col] = 1
        return OreDangoBoard(circles=circles, clues=self._read_numbers(gray, geom), links=geom.links)

    def _read_numbers(self, gray: np.ndarray, geom: OreDangoGeometry) -> list[list[int]]:
        half = CROP_HALF * geom.radius
        crops = []
        for c in geom.circles:
            crop = crop_cell(gray, c.y - half, c.y + half, c.x - half, c.x + half, margin=0).copy()
            h, w = crop.shape[:2]
            yy, xx = np.mgrid[0:h, 0:w]
            outside = (xx - (w - 1) / 2) ** 2 + (yy - (h - 1) / 2) ** 2 > (KEEP_DISC * min(h, w) / 2 / CROP_HALF) ** 2
            crop[outside] = 255
            crops.append(crop)
        numbers = read_cells(self._ocr, [crops], allow_multi_digits=True, allow_zero=True)[0]
        clues = [[NO_CLUE] * geom.cols for _ in range(geom.rows)]
        for c, n in zip(geom.circles, numbers):
            clues[c.row][c.col] = n
        return clues

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = OreDangoBoard(**data.grid)
            rows = len(board.circles)
            cols = len(board.circles[0]) if rows else 0
            if rows < 2 or cols < 2 or len(board.clues) != rows:
                return False
            for circ, clue in zip(board.circles, board.clues):
                if len(circ) != cols or len(clue) != cols:
                    return False
                if any(n != NO_CLUE and (n < 0 or not o) for o, n in zip(circ, clue)):
                    return False
            # The lattice spans the outermost circles.
            return (
                any(board.circles[0]) and any(board.circles[-1])
                and any(row[0] for row in board.circles) and any(row[-1] for row in board.circles)
            )
        except Exception:
            return False

    def to_json(self, board: OreDangoBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump()) + "\n")
