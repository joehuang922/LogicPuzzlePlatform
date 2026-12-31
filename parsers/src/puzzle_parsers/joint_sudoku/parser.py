"""Joint sudoku (ジョイント数独) parser.

The board is an N x N lattice of separate squares, found by the unequal sudoku
square-lattice detector (shared, not copied); a joint's bar touches both squares'
outlines, but the detector measures each square by its inner contour, so the
bars don't disturb it. Givens are read with the shared EasyOCR cell reader. The
joints are read geometrically: a joint is a thick bar across the middle of the
gap between two squares, so the middle band of a jointed gap has ink along
nearly its whole length, and an empty gap has none.
"""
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
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.joint_sudoku.models import JointSudokuBoard
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.relay_labels import find_relay_labels
from puzzle_parsers.unequal_sudoku.grid_detector import (
    MAX_SIZE,
    MIN_SIZE,
    SquareLattice,
    detect_lattice,
)

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

# Gap crop trims, as fractions of the gap: off the cell edges along the gap axis
# (anti-aliased outline), and across it down to the middle band the bar sits in.
_GAP_MARGIN_ALONG = 0.1
_GAP_MARGIN_ACROSS = 0.3
# A gap is jointed when this fraction of its length has ink in the middle band.
_JOINT_COVER = 0.6


def joint_cover(mask: NDArray, horizontal: bool) -> float:
    """Fraction of a gap's length with ink in its middle band (ink = nonzero).

    ``horizontal``: the gap lies between left/right cells, so its length runs
    along x (columns of the mask).
    """
    if not horizontal:
        mask = mask.T
    if mask.size == 0 or mask.shape[1] == 0:
        return 0.0
    return float((mask > 0).any(axis=0).mean())


class JointSudokuParser(PuzzleParser):
    puzzle_type = "joint-sudoku"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image.convert("RGB")), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array, report_board=True)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.canon())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> JointSudokuBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(
        self,
        img_array: NDArray,
        debug_dir: str | None = None,
        report_board: bool = False,
    ) -> JointSudokuBoard:
        gray = cv2.cvtColor(img_array, cv2.COLOR_BGR2GRAY)
        lattice = detect_lattice(gray)
        if report_board:
            self._board_located(img_array, lattice.quad())

        rois = [[crop_cell(gray, s.y, s.bottom, s.x, s.right) for s in row] for row in lattice.cells]
        cell_boxes = [[(s.y, s.bottom, s.x, s.right) for s in row] for row in lattice.cells]
        relay = find_relay_labels(self._ocr, gray, cell_boxes)
        hints = read_cells(
            self._ocr, rois, allow_multi_digits=False, max_value=lattice.size, relay_labels=relay
        )

        right, down = _read_joints(_ink_mask(gray, lattice), lattice)
        board = JointSudokuBoard(hints=hints, right=right, down=down)

        if debug_dir:
            _save_debug(img_array, lattice, board, Path(debug_dir))
        return board

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = JointSudokuBoard(**data.grid)
        except Exception:
            return False

        def shaped(grid: list[list[int]], rows: int, cols: int, hi: int) -> bool:
            return len(grid) == rows and all(
                len(r) == cols and all(0 <= v <= hi for v in r) for r in grid
            )

        n = board.size
        return (
            MIN_SIZE <= n <= MAX_SIZE
            and shaped(board.hints, n, n, n)
            and shaped(board.right, n, n - 1, 1)
            and shaped(board.down, n - 1, n, 1)
        )


def _ink_mask(gray: NDArray, lattice: SquareLattice) -> NDArray:
    """Dark-ink mask, thresholded (Otsu) over the board area only."""
    quad = lattice.quad()
    x0, y0 = np.floor(quad.min(axis=0)).astype(int)
    x1, y1 = np.ceil(quad.max(axis=0)).astype(int)
    region = gray[max(0, y0):y1, max(0, x0):x1]
    cut, _ = cv2.threshold(region, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    return (gray < cut).astype(np.uint8) * 255


def gap_covers(ink: NDArray, lattice: SquareLattice) -> tuple[list[list[float]], list[list[float]]]:
    """Each gap's :func:`joint_cover`, right gaps N x N-1 and down gaps N-1 x N."""
    cells = lattice.cells
    n = lattice.size
    right = [[0.0] * (n - 1) for _ in range(n)]
    down = [[0.0] * n for _ in range(n - 1)]
    for r in range(n):
        for c in range(n - 1):
            a, b = cells[r][c], cells[r][c + 1]
            mask = crop_cell(
                ink, max(a.y, b.y), min(a.bottom, b.bottom), a.right, b.x,
                margin=(_GAP_MARGIN_ACROSS, _GAP_MARGIN_ALONG),
            )
            right[r][c] = joint_cover(mask, horizontal=True)
    for r in range(n - 1):
        for c in range(n):
            a, b = cells[r][c], cells[r + 1][c]
            mask = crop_cell(
                ink, a.bottom, b.y, max(a.x, b.x), min(a.right, b.right),
                margin=(_GAP_MARGIN_ALONG, _GAP_MARGIN_ACROSS),
            )
            down[r][c] = joint_cover(mask, horizontal=False)
    return right, down


def _read_joints(ink: NDArray, lattice: SquareLattice) -> tuple[list[list[int]], list[list[int]]]:
    right, down = gap_covers(ink, lattice)
    joined = lambda grid: [[int(v >= _JOINT_COVER) for v in row] for row in grid]  # noqa: E731
    return joined(right), joined(down)


def _save_debug(image: NDArray, lattice: SquareLattice, board: JointSudokuBoard, out: Path) -> None:
    """``04_cells.png``: the lattice as a (2N-1) x (2N-1) grid of alternating cell
    and gap bands, each cell labelled with its given and each jointed gap with
    ``-`` (horizontal) or ``|`` (vertical)."""
    cells = lattice.cells
    n = lattice.size
    v_lines: list[int] = []
    h_lines: list[int] = []
    for i in range(n):
        v_lines += [int(np.median([row[i].x for row in cells])), int(np.median([row[i].right for row in cells]))]
        h_lines += [int(np.median([s.y for s in cells[i]])), int(np.median([s.bottom for s in cells[i]]))]
    span = 2 * n - 1
    labels: list[list[str | None]] = [[None] * span for _ in range(span)]
    for r in range(n):
        for c in range(n):
            labels[2 * r][2 * c] = str(board.hints[r][c]) if board.hints[r][c] else None
            if c < n - 1 and board.right[r][c]:
                labels[2 * r][2 * c + 1] = "-"
            if r < n - 1 and board.down[r][c]:
                labels[2 * r + 1][2 * c] = "|"
    out.mkdir(parents=True, exist_ok=True)
    grid = BoardGrid(warped=image, h_lines=h_lines, v_lines=v_lines)
    save_cell_labels(grid, labels, out / "04_cells.png")
