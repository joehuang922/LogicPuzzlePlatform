from __future__ import annotations

from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.color_nonogram.colors import INKS, name_inks
from puzzle_parsers.color_nonogram.grid_detector import (
    CELL,
    FILLED_BELOW,
    ColorNonogramGeometry,
    detect_color_nonogram,
    ground_color,
    paper_white,
)
from puzzle_parsers.color_nonogram.models import ColorNonogramBoard, ColorRun
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

# A clue cell is cropped inside its borders by this share of its size.
_MARGIN = 0.1


def _dark_on_light(cell: NDArray, ground: NDArray) -> NDArray:
    """The digit as dark ink on white, whatever the two colors (white on black, ...)."""
    away = np.linalg.norm(cell.astype(np.float32) - ground.astype(np.float32), axis=2)
    away = cv2.GaussianBlur(away, (3, 3), 0)
    top = float(np.percentile(away, 98))
    return (255 - np.clip(away / max(top, 1.0) * 255, 0, 255)).astype(np.uint8)


class ColorNonogramParser(PuzzleParser):
    puzzle_type = "color-nonogram"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        board = self._parse_image(cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR))
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> ColorNonogramBoard:
        image = cv2.imread(str(image_path))
        if image is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(image, debug_dir)

    def _parse_image(self, image: NDArray, debug_dir: str | None = None) -> ColorNonogramBoard:
        geom = detect_color_nonogram(image)
        self._board_located(image, geom.quad)

        # The printed runs of every line, outward from the grid.
        lines = [_line_cells(geom, True, r) for r in range(geom.rows)]
        lines += [_line_cells(geom, False, c) for c in range(geom.cols)]
        found = [cell for line in lines for cell in line]
        if not found:
            raise ValueError("Could not find colored clues beside the grid")
        inks = name_inks(np.array([share for _, _, share in found]))
        counts = read_cells(
            self._ocr, [[_dark_on_light(cell, ground) for cell, ground, _ in found]], allow_multi_digits=True
        )[0]
        if debug_dir:
            _write_debug(Path(debug_dir), geom, [c for c, _, _ in found], inks, counts)

        palette = [name for name in INKS if name in inks]
        clues: list[list[ColorRun]] = []
        at = 0
        for line in lines:
            # An unreadable number stays in as 1: the color totals then show the misread.
            runs = [
                ColorRun(count=max(1, counts[i]), color=palette.index(inks[i]) + 1)
                for i in range(at, at + len(line))
            ]
            clues.append(runs[::-1])
            at += len(line)
        return ColorNonogramBoard(palette=palette, rowClues=clues[: geom.rows], colClues=clues[geom.rows :])

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = ColorNonogramBoard(**data.grid)
        except Exception:
            return False
        rows, cols = len(board.rowClues), len(board.colClues)
        if not rows or not cols or not board.palette:
            return False
        if len(set(board.palette)) != len(board.palette) or not set(board.palette) <= set(INKS):
            return False
        for clues, length in ((board.rowClues, cols), (board.colClues, rows)):
            for clue in clues:
                if any(run.count < 1 or not 1 <= run.color <= len(board.palette) for run in clue):
                    return False
                gaps = sum(a.color == b.color for a, b in zip(clue, clue[1:]))
                if sum(run.count for run in clue) + gaps > length:
                    return False
        return True


def _line_cells(geom: ColorNonogramGeometry, is_row: bool, i: int) -> list[tuple[NDArray, NDArray, NDArray]]:
    """Line ``i``'s clue cells outward from the grid, up to the first paper-white one.

    Each is its crop, its ground color, and the ground as RGB shares of the page's white
    (taken from the line's nearest playable cells, so shadows across the page cancel).
    """
    x0, y0 = geom.origin
    if is_row:
        near = crop_cell(geom.warped, y0 + i * CELL, y0 + (i + 1) * CELL, x0, x0 + 3 * CELL, margin=_MARGIN)
    else:
        near = crop_cell(geom.warped, y0, y0 + 3 * CELL, x0 + i * CELL, x0 + (i + 1) * CELL, margin=_MARGIN)
    white = paper_white(near)
    corners = geom.row_corners if is_row else geom.col_corners
    out = []
    for k in range(corners.shape[1] - 1):
        # The cell's four corners, as an upright box through its edges' midpoints.
        quad = corners[i : i + 2, k : k + 2].reshape(4, 2)
        (xa, xb, xc, xd), (ya, yb, yc, yd) = np.sort(quad[:, 0]), np.sort(quad[:, 1])
        cell = crop_cell(geom.warped, (ya + yb) / 2, (yc + yd) / 2, (xa + xb) / 2, (xc + xd) / 2, margin=_MARGIN)
        ground = ground_color(cell)
        share = ground / white
        if share.min() >= FILLED_BELOW:
            break
        out.append((cell, ground, share[::-1]))
    return out


def _write_debug(folder: Path, geom: ColorNonogramGeometry, cells: list[NDArray], inks: list[str], counts: list[int]) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    view = geom.warped.copy()
    for corners in (geom.row_corners, geom.col_corners):
        for line in [*corners, *corners.transpose(1, 0, 2)]:
            cv2.polylines(view, [line.round().astype(np.int32)], False, (0, 200, 0), 2)
    cv2.imwrite(str(folder / "01_geometry.png"), view)
    # Every clue cell, twenty to a row, labelled with what was read.
    if not cells:
        return
    labels = [f"{n} {ink}" for ink, n in zip(inks, counts)]
    blank = np.full((CELL, CELL, 3), 255, np.uint8)
    tiles = [cv2.resize(cell, (CELL, CELL)) for cell in cells]
    pad = -len(tiles) % 20
    tiles += [blank] * pad
    labels += [""] * pad
    sheet = np.vstack([np.hstack(tiles[i : i + 20]) for i in range(0, len(tiles), 20)])
    lines = [k * CELL for k in range(max(20, len(tiles) // 20) + 1)]
    grid = BoardGrid(warped=sheet, h_lines=lines[: len(tiles) // 20 + 1], v_lines=lines[:21])
    save_cell_labels(grid, [labels[i : i + 20] for i in range(0, len(labels), 20)], folder / "04_cells.png")
