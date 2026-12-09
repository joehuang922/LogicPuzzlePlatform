"""Three-way Road parser: a plain grid with ▽ cells and circles on its lines, no OCR or Gemini."""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.three_way_road.grid_detector import detect_three_way_road
from puzzle_parsers.three_way_road.models import ThreeWayRoadBoard


class ThreeWayRoadParser(PuzzleParser):
    puzzle_type = "three-way-road"
    locates_board = True

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> ThreeWayRoadBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> ThreeWayRoadBoard:
        geom = detect_three_way_road(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.grid.quad)
        return ThreeWayRoadBoard(
            width=geom.grid.cols,
            height=geom.grid.rows,
            triangles=[[r, c] for r, c in geom.triangles],
            circles=[{"dr": k.dr, "dc": k.dc, "color": k.color} for k in geom.circles],
        )

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = ThreeWayRoadBoard(**data.grid)
            rows, cols = board.height, board.width
            if rows < 2 or cols < 2:
                return False
            cells = set()
            for t in board.triangles:
                if len(t) != 2 or not (0 <= t[0] < rows and 0 <= t[1] < cols) or tuple(t) in cells:
                    return False
                cells.add(tuple(t))
            spots = set()
            for k in board.circles:
                if not (1 <= k.dr <= 2 * rows - 1 and 1 <= k.dc <= 2 * cols - 1):
                    return False
                if (k.dr % 2 == 1 and k.dc % 2 == 1) or k.color not in (0, 1, 2) or (k.dr, k.dc) in spots:
                    return False
                spots.add((k.dr, k.dc))
            return True
        except Exception:
            return False

    def to_json(self, board: ThreeWayRoadBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
