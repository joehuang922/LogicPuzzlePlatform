"""Calc sudoku (演算ナンプレ) parser.

The board is unequal sudoku's: an N x N lattice of separate squares, found by
the unequal sudoku square-lattice detector (shared, not copied), with a 9x9 read
as 3x3 boxes and a smaller board as boxless. Givens are read with the shared
EasyOCR cell reader.

Each gap between neighbouring squares holds nothing, an inequality chevron, or
a number: a sum (``11``) or a difference (``-3``). A gap is classified by its
ink, between the two squares' outlines:

- A chevron is one stroke pair spanning the gap: a single blob about as long
  along the gap as across it, that a V drawn in its bounding box overlaps well.
  Its direction is unequal sudoku's ``sign_direction``.
- Anything else is a number. Digits are upright in both gap directions, so in
  a horizontal gap they stand taller than the chevron's span and in a vertical
  gap they lie wider, and a V fits them poorly. The minus sign is the flat
  short blob to their left; it is blanked out and the digits are read with the
  shared EasyOCR reader (multi-digit), then checked against the range a sum
  (3..2N-1) or difference (1..N-1) can take. An unreadable or impossible number
  leaves the gap empty for the reviewer.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.calc_sudoku.models import CalcSudokuBoard
from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.relay_labels import find_relay_labels
from puzzle_parsers.unequal_sudoku.grid_detector import (
    MAX_SIZE,
    MIN_SIZE,
    SquareLattice,
    detect_lattice,
)
from puzzle_parsers.unequal_sudoku.parser import sign_direction

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

# Gap crop trim across the gap's ends (fraction of the cell side); none along
# it: a number reaches from outline to outline.
_GAP_MARGIN_ACROSS = 0.05
# Ink blobs smaller than this fraction of the gap crop are specks.
_MIN_BLOB = 0.004
# A chevron: its blob's across / along extents within these, and a V in its
# bounding box overlapping it by at least this much (intersection over union).
_CHEVRON_ASPECT = (0.8, 1.4)
_CHEVRON_FIT = 0.5
# Other blobs at least this fraction of the main one's area mean several glyphs.
_SECOND_BLOB = 0.25
# A minus sign: wider than tall (its end can be clipped at the outline), and under this fraction of
# the digits' height.
_MINUS_FLAT = 1.1
# The digits' share of the height of the crop handed to the reader, as a given
# fills its cell.
_DIGIT_FILL = 0.6
_MINUS_HEIGHT = 0.6


@dataclass(frozen=True)
class GapReading:
    """What one gap holds: ``sign`` 1/2 (as unequal sudoku), or a number
    (``number`` True, ``negative`` for a difference), or nothing."""

    sign: int = 0
    number: bool = False
    negative: bool = False


def _blobs(mask: NDArray) -> tuple[NDArray, NDArray, list[int]]:
    m = (mask > 0).astype(np.uint8)
    _, labels, stats, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    keep = [i for i in range(1, len(stats)) if stats[i, cv2.CC_STAT_AREA] >= _MIN_BLOB * m.size]
    return labels, stats, keep


def chevron_fit(blob: NDArray) -> float:
    """Best overlap (IoU) of ``blob`` with a < or > drawn in its bounding box, with
    the stroke width its area implies. The blob's gap axis runs along x."""
    ys, xs = np.where(blob)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    arm = 2 * np.hypot(x1 - x0 + 1, (y1 - y0 + 1) / 2)
    stroke = max(1, int(round(blob.sum() / arm)))
    best = 0.0
    for tip, opening in ((x0, x1), (x1, x0)):
        tpl = np.zeros(blob.shape, np.uint8)
        pts = np.array([[opening, y0], [tip, (y0 + y1) // 2], [opening, y1]], np.int32)
        cv2.polylines(tpl, [pts], False, 1, thickness=stroke)
        t = tpl.astype(bool)
        best = max(best, float((t & blob).sum() / max(1, (t | blob).sum())))
    return best


def classify_gap(mask: NDArray, horizontal: bool) -> GapReading:
    """Read one gap's ink mask (ink = nonzero): a chevron, a number or nothing.

    ``horizontal``: the gap lies between left / right cells.
    """
    if mask.size == 0:
        return GapReading()
    labels, stats, keep = _blobs(mask)
    if not keep:
        return GapReading()
    main = max(keep, key=lambda i: stats[i, cv2.CC_STAT_AREA])
    area = stats[main, cv2.CC_STAT_AREA]
    others = [i for i in keep if i != main and stats[i, cv2.CC_STAT_AREA] >= _SECOND_BLOB * area]
    blob = labels == main
    aligned = blob.T if not horizontal else blob  # rows across the gap, columns along it
    ys, xs = np.where(aligned)
    along, across = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
    lo, hi = _CHEVRON_ASPECT
    if not others and lo <= across / along <= hi and chevron_fit(aligned) >= _CHEVRON_FIT:
        sign = sign_direction(mask, horizontal=horizontal)
        if sign:
            return GapReading(sign=sign)
    # A number. The minus is a flat blob, short beside the digits, left of them.
    digit_h = max(stats[i, cv2.CC_STAT_HEIGHT] for i in keep)
    digit_left = min(
        stats[i, cv2.CC_STAT_LEFT] for i in keep if stats[i, cv2.CC_STAT_HEIGHT] >= _MINUS_HEIGHT * digit_h
    )
    negative = any(
        stats[i, cv2.CC_STAT_WIDTH] >= _MINUS_FLAT * stats[i, cv2.CC_STAT_HEIGHT]
        and stats[i, cv2.CC_STAT_HEIGHT] < _MINUS_HEIGHT * digit_h
        and stats[i, cv2.CC_STAT_LEFT] < digit_left
        for i in keep
    )
    return GapReading(number=True, negative=negative)


def digits_only(gray: NDArray, mask: NDArray) -> NDArray:
    """The gap's digits alone on white, framed like a given in its cell (the
    digits about 60% of the crop's height, centred): specks, the minus sign and
    the outlines' edges are blanked out, and the frame keeps the shared reader's
    ink and glyph-height tests as they are for a cell."""
    labels, stats, keep = _blobs(mask)
    if not keep:
        return np.full((32, 32), 255, np.uint8)
    digit_h = max(stats[i, cv2.CC_STAT_HEIGHT] for i in keep)
    digits = np.zeros(mask.shape, np.uint8)
    for i in keep:
        if stats[i, cv2.CC_STAT_HEIGHT] >= _MINUS_HEIGHT * digit_h:
            digits[labels == i] = 1
    near = cv2.dilate(digits, np.ones((3, 3), np.uint8)) > 0
    ys, xs = np.nonzero(near)
    # The digits' bounding box inside the gap crop (already cut with crop_cell).
    box = np.s_[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1]
    inside = near[box]
    glyph = np.full(inside.shape, 255, np.uint8)
    glyph[inside] = gray[box][inside]
    h, w = glyph.shape
    side_h = int(round(h / _DIGIT_FILL))
    side_w = max(side_h, w + (side_h - h))
    py, px = (side_h - h) // 2, (side_w - w) // 2
    return cv2.copyMakeBorder(glyph, py, side_h - h - py, px, side_w - w - px, cv2.BORDER_CONSTANT, value=255)


class CalcSudokuParser(PuzzleParser):
    puzzle_type = "calc-sudoku"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image.convert("RGB")), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array, report_board=True)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.canon())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> CalcSudokuBoard:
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
    ) -> CalcSudokuBoard:
        gray = cv2.cvtColor(img_array, cv2.COLOR_BGR2GRAY)
        lattice = detect_lattice(gray)
        if report_board:
            self._board_located(img_array, lattice.quad())
        n = lattice.size

        rois = [[crop_cell(gray, s.y, s.bottom, s.x, s.right) for s in row] for row in lattice.cells]
        cell_boxes = [[(s.y, s.bottom, s.x, s.right) for s in row] for row in lattice.cells]
        relay = find_relay_labels(self._ocr, gray, cell_boxes)
        hints = read_cells(
            self._ocr, rois, allow_multi_digits=False, max_value=n, relay_labels=relay
        )

        ink = _ink_mask(gray, lattice)
        gaps = _gap_crops(gray, ink, lattice)
        readings = {key: classify_gap(mask, key[0] == "r") for key, (_, mask) in gaps.items()}
        numbered = [key for key, g in readings.items() if g.number]
        values = read_cells(
            self._ocr,
            [[digits_only(*gaps[key]) for key in numbered]],
            allow_multi_digits=True,
            max_value=2 * n - 1,
        )[0] if numbered else []

        right = [[0] * (n - 1) for _ in range(n)]
        down = [[0] * n for _ in range(n - 1)]
        right_num = [[0] * (n - 1) for _ in range(n)]
        down_num = [[0] * n for _ in range(n - 1)]
        for (kind, r, c), g in readings.items():
            (right if kind == "r" else down)[r][c] = g.sign
        for key, v in zip(numbered, values):
            kind, r, c = key
            if readings[key].negative:
                v = -v if 1 <= v <= n - 1 else 0
            elif not 3 <= v <= 2 * n - 1:
                v = 0
            (right_num if kind == "r" else down_num)[r][c] = v

        board = CalcSudokuBoard(
            hints=hints, right=right, down=down, right_num=right_num, down_num=down_num,
            boxes=n == MAX_SIZE,
        )
        if debug_dir:
            _save_debug(img_array, lattice, board, Path(debug_dir))
        return board

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = CalcSudokuBoard(**data.grid)
        except Exception:
            return False

        n = board.size
        right_num = board.right_num if board.right_num is not None else [[0] * (n - 1) for _ in range(n)]
        down_num = board.down_num if board.down_num is not None else [[0] * n for _ in range(n - 1)]

        def shaped(grid: list[list[int]], rows: int, cols: int, ok) -> bool:
            return len(grid) == rows and all(len(r) == cols and all(ok(v) for v in r) for r in grid)

        sign = lambda v: 0 <= v <= 2  # noqa: E731
        number = lambda v: v == 0 or 3 <= v <= 2 * n - 1 or 1 <= -v <= n - 1  # noqa: E731
        one_clue = all(
            not (s and k)
            for signs, nums in ((board.right, right_num), (board.down, down_num))
            for srow, nrow in zip(signs, nums)
            for s, k in zip(srow, nrow)
        )
        return (
            MIN_SIZE <= n <= MAX_SIZE
            and (not board.boxes or board.room_width * board.room_height == n)
            and shaped(board.hints, n, n, lambda v: 0 <= v <= n)
            and shaped(board.right, n, n - 1, sign)
            and shaped(board.down, n - 1, n, sign)
            and shaped(right_num, n, n - 1, number)
            and shaped(down_num, n - 1, n, number)
            and one_clue
        )


def _ink_mask(gray: NDArray, lattice: SquareLattice) -> NDArray:
    """Dark-ink mask, thresholded (Otsu) over the board area only, so the gaps'
    light box shading reads as paper."""
    quad = lattice.quad()
    x0, y0 = np.floor(quad.min(axis=0)).astype(int)
    x1, y1 = np.ceil(quad.max(axis=0)).astype(int)
    region = gray[max(0, y0):y1, max(0, x0):x1]
    cut, _ = cv2.threshold(region, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    return (gray < cut).astype(np.uint8) * 255


def _gap_crops(
    gray: NDArray, ink: NDArray, lattice: SquareLattice
) -> dict[tuple[str, int, int], tuple[NDArray, NDArray]]:
    """Every gap's (grey crop, ink mask), keyed ("r" | "d", row, col): the gap
    between the two squares' outlines, trimmed a little at its ends."""
    cells = lattice.cells
    n = lattice.size
    out: dict[tuple[str, int, int], tuple[NDArray, NDArray]] = {}
    for r in range(n):
        for c in range(n - 1):
            a, b = cells[r][c], cells[r][c + 1]
            box = (max(a.y, b.y), min(a.bottom, b.bottom), a.right, b.x)
            m = (_GAP_MARGIN_ACROSS, 0.0)
            out[("r", r, c)] = (crop_cell(gray, *box, margin=m), crop_cell(ink, *box, margin=m))
    for r in range(n - 1):
        for c in range(n):
            a, b = cells[r][c], cells[r + 1][c]
            box = (a.bottom, b.y, max(a.x, b.x), min(a.right, b.right))
            m = (0.0, _GAP_MARGIN_ACROSS)
            out[("d", r, c)] = (crop_cell(gray, *box, margin=m), crop_cell(ink, *box, margin=m))
    return out


def gap_readings(img_array: NDArray) -> dict[tuple[str, int, int], GapReading]:
    """Every gap's classification on a photo (no OCR): for tests and debugging."""
    gray = cv2.cvtColor(img_array, cv2.COLOR_BGR2GRAY)
    lattice = detect_lattice(gray)
    gaps = _gap_crops(gray, _ink_mask(gray, lattice), lattice)
    return {key: classify_gap(mask, key[0] == "r") for key, (_, mask) in gaps.items()}


_SIGN_GLYPH = {(True, 1): "<", (True, 2): ">", (False, 1): "^", (False, 2): "v"}


def _save_debug(image: NDArray, lattice: SquareLattice, board: CalcSudokuBoard, out: Path) -> None:
    """``04_cells.png``: the lattice as a (2N-1) x (2N-1) grid of alternating cell
    and gap bands, each cell labelled with its given and each gap with its sign or
    number."""
    cells = lattice.cells
    n = lattice.size
    v_lines: list[int] = []
    h_lines: list[int] = []
    for i in range(n):
        v_lines += [int(np.median([row[i].x for row in cells])), int(np.median([row[i].right for row in cells]))]
        h_lines += [int(np.median([s.y for s in cells[i]])), int(np.median([s.bottom for s in cells[i]]))]
    span = 2 * n - 1
    labels: list[list[str | None]] = [[None] * span for _ in range(span)]

    def clue(horizontal: bool, sign: int, num: int) -> str | None:
        if num:
            return str(num)
        return _SIGN_GLYPH.get((horizontal, sign))

    for r in range(n):
        for c in range(n):
            labels[2 * r][2 * c] = str(board.hints[r][c]) if board.hints[r][c] else None
            if c < n - 1:
                labels[2 * r][2 * c + 1] = clue(True, board.right[r][c], (board.right_num or [])[r][c])
            if r < n - 1:
                labels[2 * r + 1][2 * c] = clue(False, board.down[r][c], (board.down_num or [])[r][c])
    out.mkdir(parents=True, exist_ok=True)
    grid = BoardGrid(warped=image, h_lines=h_lines, v_lines=v_lines)
    save_cell_labels(grid, labels, out / "04_cells.png")
