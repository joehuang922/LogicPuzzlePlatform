from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import read_grid_clues
from puzzle_parsers.relay_labels import find_relay_labels, grid_boxes
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.diff_one_sudoku.grid_detector import SIZE, detect_diff_one_sudoku_grid
from puzzle_parsers.diff_one_sudoku.models import DiffOneSudokuBoard
from puzzle_parsers.models import PuzzleData

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

# How far either side of a grid line the double-line test looks, as a fraction of
# the cell pitch. A double line's two outlines sit within about 0.05 of the line;
# a digit's stroke starts beyond 0.15, so it never forms the far side of a core.
REACH = 0.12
# The stretch of the edge sampled, as fractions of its length: the bar is about
# 80% of a cell long and centred, so its middle is always covered.
ALONG = (0.3, 0.7)
# A double line's white core is at least this wide (fraction of the pitch); the
# samples measure 0.057-0.076.
MIN_CORE = 0.03
# Ink must stand out from paper by this much (grey levels) for the profile to count.
MIN_CONTRAST = 40


def _dark_runs(mask: NDArray) -> list[tuple[int, int]]:
    """[start, end) of each run of True in a 1-D mask."""
    runs: list[tuple[int, int]] = []
    i = 0
    while i < len(mask):
        if mask[i]:
            j = i
            while j < len(mask) and mask[j]:
                j += 1
            runs.append((i, j))
            i = j
        else:
            i += 1
    return runs


def _has_double_line(profile: NDArray, pitch: float) -> bool:
    """Is there an ink - white core - ink pattern across this edge profile?

    A plain edge is one dark run (a thin line, or a solid thick box line); a
    double line is two outlines around a white slot, on thin and thick lines alike.
    """
    paper = float(np.percentile(profile, 90))
    ink = float(profile.min())
    if paper - ink < MIN_CONTRAST:
        return False
    runs = _dark_runs(profile < ink + 0.5 * (paper - ink))
    if len(runs) < 2:
        return False
    core = max(runs[k + 1][0] - runs[k][1] for k in range(len(runs) - 1))
    return core >= max(2.0, MIN_CORE * pitch)


def read_double_lines(gray: NDArray, geom: BoardGrid) -> tuple[list[list[int]], list[list[int]]]:
    """The double lines on the grid's interior edges: (right 9x8, down 8x9) of 0/1.

    Each edge is read from a strip across its middle, averaged along the edge into
    a profile across it; see ``_has_double_line``.
    """
    h, v = geom.h_lines, geom.v_lines
    pitch_x, pitch_y = geom.cell_w, geom.cell_h
    right = [[0] * (SIZE - 1) for _ in range(SIZE)]
    down = [[0] * SIZE for _ in range(SIZE - 1)]
    for r in range(SIZE):
        y0, y1 = h[r], h[r + 1]
        a, b = int(y0 + ALONG[0] * (y1 - y0)), int(y0 + ALONG[1] * (y1 - y0))
        reach = max(2, int(round(REACH * pitch_x)))
        for c in range(SIZE - 1):
            x = v[c + 1]
            strip = gray[a:b, max(0, x - reach) : x + reach + 1].astype(float)
            right[r][c] = int(_has_double_line(strip.mean(axis=0), pitch_x))
    for c in range(SIZE):
        x0, x1 = v[c], v[c + 1]
        a, b = int(x0 + ALONG[0] * (x1 - x0)), int(x0 + ALONG[1] * (x1 - x0))
        reach = max(2, int(round(REACH * pitch_y)))
        for r in range(SIZE - 1):
            y = h[r + 1]
            strip = gray[max(0, y - reach) : y + reach + 1, a:b].astype(float)
            down[r][c] = int(_has_double_line(strip.mean(axis=1), pitch_y))
    return right, down


class DiffOneSudokuParser(PuzzleParser):
    puzzle_type = "diff-1-sudoku"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> DiffOneSudokuBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> DiffOneSudokuBoard:
        geom = detect_diff_one_sudoku_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)

        # Givens are single digits 1-9, as on a 9x9 sudoku.
        relay = find_relay_labels(self._ocr, gray, grid_boxes(geom.h_lines, geom.v_lines))
        hints = read_grid_clues(
            self._ocr, gray, geom.h_lines, geom.v_lines, allow_multi_digits=False, max_value=SIZE,
            relay_labels=relay,
        )
        right, down = read_double_lines(gray, geom)

        if debug_dir:
            self._save_overlay(geom, hints, right, down, Path(debug_dir))
        return DiffOneSudokuBoard(hints=hints, right=right, down=down)

    @staticmethod
    def _save_overlay(
        geom: BoardGrid, hints: list[list[int]], right: list[list[int]], down: list[list[int]], debug_dir: Path
    ) -> None:
        save_cell_labels(
            geom,
            [[str(v) if v else None for v in row] for row in hints],
            debug_dir / "05_cells.png",
        )
        # The double lines read, as red bars on the warped board.
        vis = geom.warped.copy()
        h, v = geom.h_lines, geom.v_lines
        for r in range(SIZE):
            for c in range(SIZE - 1):
                if right[r][c]:
                    x = v[c + 1]
                    cv2.line(vis, (x, int(h[r] + 0.2 * geom.cell_h)), (x, int(h[r + 1] - 0.2 * geom.cell_h)), (0, 0, 255), 4)
        for r in range(SIZE - 1):
            for c in range(SIZE):
                if down[r][c]:
                    y = h[r + 1]
                    cv2.line(vis, (int(v[c] + 0.2 * geom.cell_w), y), (int(v[c + 1] - 0.2 * geom.cell_w), y), (0, 0, 255), 4)
        cv2.imwrite(str(debug_dir / "06_double_lines.png"), vis)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = DiffOneSudokuBoard(**data.grid)
        except Exception:
            return False

        def fits(rows: list[list[int]], h: int, w: int, hi: int) -> bool:
            return len(rows) == h and all(len(row) == w and all(0 <= x <= hi for x in row) for row in rows)

        return (
            fits(board.hints, SIZE, SIZE, SIZE)
            and fits(board.right, SIZE, SIZE - 1, 1)
            and fits(board.down, SIZE - 1, SIZE, 1)
        )

    def to_json(self, board: DiffOneSudokuBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
