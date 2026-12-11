from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.base import PuzzleParser, timed
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.kakuro.grid_detector import (
    detect_kakuro_grid,
)
from puzzle_parsers.kakuro.models import KakuroBoard, KakuroClueCell, KakuroEmptyCell
from puzzle_parsers.recognition import CellRecognizer, GeminiRecognizer
from puzzle_parsers.cell_classify import DualInteger, DualIntegerTarget, classify_cells
from puzzle_parsers.cell_ocr import crop_cell

# Two print styles.
#
# Disc style (Nikoli): a clue cell is grey-shaded (with a white diagonal and
# white clue discs), not black, so cell_fill.is_filled does not apply: only
# 13-31% of its pixels are black-dark. Mean brightness separates the two
# cleanly: shaded cells <= ~171, plain >= ~241 on every sample at full and
# Android size.
#
# Triangle style (P.Creation, block kakuro): a clue cell is white or pale grey,
# split by a thin diagonal; a half with no clue is a solid black triangle. A
# cell with a clue in each half has no triangle and is as bright as a plain
# cell (194-235), as is a block kakuro cell holding a block's sum in its
# corner, so the diagonal line tells it apart: it crosses the whole cell
# (coverage 1.00), a corner sum touches its end only (<= 0.41).
BLACK_THRESHOLD = 200
DIAGONAL_COVERAGE = 0.65
# The median clue cell's darker half: 10-26 in the triangle style (black
# triangles), >= 88 in the disc style (grey shading).
TRIANGLE_STYLE_DARK_HALF = 55


def diagonal_coverage(cell: NDArray) -> float:
    """How much of a cell's top-left to bottom-right diagonal is drawn.

    The fraction of points along the middle 70% of the diagonal with a dark
    pixel within ~3% of a cell. Dark is relative to the cell's own paper: the
    hairline diagonal of a two-clue cell is only grey after an Android-size
    downscale (1.00 at any offset 40-70 on every sample, at both sizes; a
    fixed 140 lost it), while a block sum covers <= 0.41.
    """
    h, w = cell.shape
    dark = float(np.percentile(cell, 95)) - 50
    reach = max(2, int(0.03 * h))
    points = np.linspace(0.15, 0.85, 29)
    hits = 0
    for t in points:
        y, x = int(t * h), int(t * w)
        window = cell[max(0, y - reach): y + reach + 1, max(0, x - reach): x + reach + 1]
        hits += int(window.min() < dark)
    return hits / len(points)


def _halves(cell: NDArray) -> tuple[float, float]:
    """Mean brightness of the upper-right and lower-left halves, off the diagonal."""
    h, w = cell.shape
    yy, xx = np.mgrid[0:h, 0:w]
    upper = xx / w > yy / h + 0.1
    lower = yy / h > xx / w + 0.1
    return float(cell[upper].mean()), float(cell[lower].mean())


def _whiten_triangles(crop: NDArray) -> NDArray:
    """A triangle-style clue crop with its black triangle (and any black
    border bleed) painted white, leaving dark digits on light paper."""
    _, dark = cv2.threshold(crop, 80, 255, cv2.THRESH_BINARY_INV)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(dark, connectivity=8)
    out = crop.copy()
    big = 0.08 * crop.size
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] > big:
            out[labels == i] = 255
    return out


class KakuroParser(PuzzleParser):
    puzzle_type = "kakuro"

    def __init__(self, recognizer: CellRecognizer | None = None, **kwargs) -> None:
        self._recognizer = recognizer or GeminiRecognizer(**kwargs)

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        grid = board.model_dump()
        return PuzzleData(puzzle_type=self.puzzle_type, grid=grid)

    def parse_file(
        self, image_path: str | Path, debug_dir: str | None = None
    ) -> KakuroBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(
        self, img_array: np.ndarray, debug_dir: str | None = None
    ) -> KakuroBoard:
        _, _, cells = self._read_board(img_array, debug_dir=debug_dir)
        return KakuroBoard(cells=cells)

    def _read_board(
        self, img_array: np.ndarray, debug_dir: str | None = None
    ) -> tuple[BoardGrid, NDArray, list[list[KakuroClueCell | KakuroEmptyCell]]]:
        """The board's grid, its warped grey image and its cells (block kakuro reuses it)."""
        with timed("kakuro grid detect"):
            geom = detect_kakuro_grid(img_array, debug_dir=debug_dir)
        warped_gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)

        with timed("kakuro classify + recognize"):
            cells = self._classify_cells(warped_gray, geom, debug_dir=debug_dir)
        return geom, warped_gray, cells

    def _classify_cells(
        self,
        warped_gray: NDArray,
        geom: BoardGrid,
        debug_dir: str | None = None,
    ) -> list[list[KakuroClueCell | KakuroEmptyCell]]:
        rows, cols = geom.rows, geom.cols
        cells: list[list[KakuroClueCell | KakuroEmptyCell]] = []
        clue_cell_coords: list[tuple[int, int]] = []
        clue_cell_crops: list[NDArray] = []

        for r in range(rows):
            row: list[KakuroClueCell | KakuroEmptyCell] = []
            for c in range(cols):
                y1 = geom.h_lines[r]
                y2 = geom.h_lines[r + 1]
                x1 = geom.v_lines[c]
                x2 = geom.v_lines[c + 1]

                mean_val = np.mean(crop_cell(warped_gray, y1, y2, x1, x2, margin=0.15))
                is_clue = mean_val < BLACK_THRESHOLD or (
                    diagonal_coverage(crop_cell(warped_gray, y1, y2, x1, x2, margin=0.06))
                    >= DIAGONAL_COVERAGE
                )

                if is_clue:
                    # Dark cell = clue cell (may have numbers)
                    row.append(KakuroClueCell())  # placeholder
                    clue_cell_coords.append((r, c))
                    # Use the full cell (not margined) for number reading
                    clue_cell_crops.append(crop_cell(warped_gray, y1, y2, x1, x2, margin=0))
                else:
                    row.append(KakuroEmptyCell())
            cells.append(row)

        # Read the clue numbers with the shared classifier. Disc-style crops
        # are inverted (white-on-grey clue -> dark-on-light) but NOT binarized:
        # Otsu destroys the faint, soft-focus strokes of multi-digit clues
        # (18->1, 29->2), and inversion turns dark edge-bleed from neighbouring
        # cells into white rather than readable strokes. Triangle-style digits
        # are already dark on light: only the black triangles are painted out.
        # Plain cells stay blank so the classifier skips them.
        if clue_cell_crops:
            triangle_style = (
                np.median([min(_halves(crop)) for crop in clue_cell_crops])
                < TRIANGLE_STYLE_DARK_HALF
            )
            blank = np.full_like(clue_cell_crops[0], 255)
            crops = [[blank] * cols for _ in range(rows)]
            for (r, c), crop in zip(clue_cell_coords, clue_cell_crops):
                crops[r][c] = (
                    _whiten_triangles(crop) if triangle_style else cv2.bitwise_not(crop)
                )
            read = classify_cells(self._recognizer, crops, [DualIntegerTarget()])
            for r, c in clue_cell_coords:
                cls = read[r][c]
                if isinstance(cls, DualInteger):
                    cells[r][c] = KakuroClueCell(
                        right=cls.top_right or None, down=cls.bottom_left or None
                    )

        # Post-process: fix single-number clue cells using structural constraints.
        # A cell can only have right if there's an empty cell to its right,
        # and can only have down if there's an empty cell below it.
        for r in range(rows):
            for c in range(cols):
                cell = cells[r][c]
                if cell.type != "clue":
                    continue
                has_empty_right = (c + 1 < cols and cells[r][c + 1].type == "empty")
                has_empty_below = (r + 1 < rows and cells[r + 1][c].type == "empty")

                if cell.right is not None and cell.down is None:
                    # Single number claimed as right — verify
                    if not has_empty_right and has_empty_below:
                        cells[r][c] = KakuroClueCell(right=None, down=cell.right)
                elif cell.right is None and cell.down is not None:
                    # Single number claimed as down — verify
                    if not has_empty_below and has_empty_right:
                        cells[r][c] = KakuroClueCell(right=cell.down, down=None)

        return cells

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = KakuroBoard(**data.grid)
            rows = len(board.cells)
            if rows < 2:
                return False
            cols = len(board.cells[0])
            if cols < 2:
                return False
            for row in board.cells:
                if len(row) != cols:
                    return False
                for cell in row:
                    if cell.type == "clue":
                        if cell.right is not None and not (1 <= cell.right <= 45):
                            return False
                        if cell.down is not None and not (1 <= cell.down <= 45):
                            return False
                    elif cell.type != "empty":
                        return False
            return True
        except Exception:
            return False

    def to_json(self, board: KakuroBoard, output_path: str | Path) -> None:
        output_path = Path(output_path)
        output_path.write_text(json.dumps(board.model_dump(), indent=4) + "\n")
