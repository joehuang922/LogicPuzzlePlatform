"""Chain sudoku (数鎖数独) parser.

The board is an N x N lattice of separate squares, found by the unequal sudoku
square-lattice detector (shared, not copied). Givens are read with the shared
EasyOCR cell reader. Links are read geometrically from the ink in each gap:

- a side gap (``h``, ``v``) is sampled along the segment between the two
  squares' facing edges, through the squares' centres;
- a corner gap (``dr``, ``dl``) along the diagonal between the two squares'
  facing corners, leaving out the middle, where the other diagonal may cross.

Across each segment we take a darkness profile (the median over the samples
along it), normalised between the board's ink and paper levels. A run of dark
profile is a bar; a narrow one, or one whose middle is as dark as its edges, is
black; otherwise its middle, measured against the gap's own background, tells
grey (mid) from white (paper).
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
from puzzle_parsers.chain_sudoku.models import ChainLinks, ChainSudokuBoard
from puzzle_parsers.debug_overlay import save_cell_labels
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

# Stretches of a segment sampled, as fractions of its length: a side gap away
# from the outlines at its ends; a diagonal away from the corners and from the
# middle, where the crossing diagonal runs.
_SIDE_SPANS = ((0.15, 0.85),)
_DIAGONAL_SPANS = ((0.10, 0.33), (0.67, 0.90))
# Half-width of the profile across a segment, as a fraction of the cell size.
_PROFILE_HALF = 0.16
# Ink and paper levels: percentiles of the board area's gray values.
_INK_PERCENTILE = 2
_PAPER_PERCENTILE = 90
# Profile darkness (0 paper, 1 ink) at which a bar's edge counts as ink.
_EDGE_DARK = 0.45
# Narrowest bar, as a fraction of the cell size (thinner is noise).
_MIN_BAR = 0.03
# A bar's middle above this (relative to the gap's background) is black, above
# _GREY_MIDDLE grey, else white. The samples measure black >= 0.8, grey
# 0.17-0.43 and white about 0.
_BLACK_MIDDLE = 0.6
_GREY_MIDDLE = 0.09

_DIRS = ("h", "v", "dr", "dl")


def classify_profile(profile: NDArray, cell_size: float) -> int:
    """A link's style from its darkness profile across the bar: 0 none, 1 black,
    2 grey, 3 white."""
    dark = np.where(profile > _EDGE_DARK)[0]
    if len(dark) == 0:
        return 0
    lo, hi = int(dark[0]), int(dark[-1])
    span = hi - lo + 1
    if span < _MIN_BAR * cell_size:
        return 0
    bar = profile[lo:hi + 1]
    middle = bar[span // 3: span - span // 3]
    outside = np.concatenate([profile[:max(0, lo - 2)], profile[hi + 3:]])
    background = float(np.median(outside)) if len(outside) else 0.0
    level = (float(middle.mean()) - background) / max(0.3, 1.0 - background)
    if level > _BLACK_MIDDLE:
        return 1
    return 2 if level > _GREY_MIDDLE else 3


def _segment_profile(
    gray: NDArray,
    a: tuple[float, float],
    b: tuple[float, float],
    spans: tuple[tuple[float, float], ...],
    half: int,
    paper: float,
    ink: float,
) -> NDArray:
    """Median darkness across the segment a-b, over the stretches ``spans``."""
    start = np.array(a, dtype=float)
    d = np.array(b, dtype=float) - start
    length = float(np.hypot(*d)) or 1.0
    normal = np.array([-d[1], d[0]]) / length
    ts = np.concatenate([np.linspace(t0, t1, max(3, int((t1 - t0) * length))) for t0, t1 in spans])
    ss = np.arange(-half, half + 1)
    pts = start + ts[:, None, None] * d + ss[None, :, None] * normal
    values = cv2.remap(
        gray,
        pts[..., 0].astype(np.float32),
        pts[..., 1].astype(np.float32),
        cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REPLICATE,
    ).astype(float)
    darkness = np.clip((paper - values) / max(1.0, paper - ink), 0.0, 1.5)
    return np.median(darkness, axis=0)


def _segments(lattice: SquareLattice, direction: str, r: int, c: int):
    """The segment a link slot is read along: facing edges' centres for a side
    gap, facing corners for a diagonal."""
    cells = lattice.cells
    if direction == "h":
        p, q = cells[r][c], cells[r][c + 1]
        return (p.right, p.cy), (q.x, q.cy), _SIDE_SPANS
    if direction == "v":
        p, q = cells[r][c], cells[r + 1][c]
        return (p.cx, p.bottom), (q.cx, q.y), _SIDE_SPANS
    if direction == "dr":
        p, q = cells[r][c], cells[r + 1][c + 1]
        return (p.right, p.bottom), (q.x, q.y), _DIAGONAL_SPANS
    p, q = cells[r][c + 1], cells[r + 1][c]
    return (p.x, p.bottom), (q.right, q.y), _DIAGONAL_SPANS


def _shape(direction: str, n: int) -> tuple[int, int]:
    if direction == "h":
        return n, n - 1
    if direction == "v":
        return n - 1, n
    return n - 1, n - 1


def read_links(gray: NDArray, lattice: SquareLattice) -> ChainLinks:
    n = lattice.size
    quad = lattice.quad()
    x0, y0 = np.floor(quad.min(axis=0)).astype(int)
    x1, y1 = np.ceil(quad.max(axis=0)).astype(int)
    region = gray[max(0, y0):y1, max(0, x0):x1]
    ink = float(np.percentile(region, _INK_PERCENTILE))
    paper = float(np.percentile(region, _PAPER_PERCENTILE))
    half = max(3, round(lattice.cell_size * _PROFILE_HALF))
    grids: dict[str, list[list[int]]] = {}
    for direction in _DIRS:
        rows, cols = _shape(direction, n)
        grid = []
        for r in range(rows):
            line = []
            for c in range(cols):
                a, b, spans = _segments(lattice, direction, r, c)
                profile = _segment_profile(gray, a, b, spans, half, paper, ink)
                line.append(classify_profile(profile, lattice.cell_size))
            grid.append(line)
        grids[direction] = grid
    return ChainLinks(**grids)


class ChainSudokuParser(PuzzleParser):
    puzzle_type = "chain-sudoku"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image.convert("RGB")), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array, report_board=True)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.canon())

    def parse_file(
        self, image_path: str | Path, debug_dir: str | None = None
    ) -> ChainSudokuBoard:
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
    ) -> ChainSudokuBoard:
        gray = cv2.cvtColor(img_array, cv2.COLOR_BGR2GRAY)
        lattice = detect_lattice(gray)
        if report_board:
            self._board_located(img_array, lattice.quad())

        rois = [
            [crop_cell(gray, s.y, s.bottom, s.x, s.right) for s in row]
            for row in lattice.cells
        ]
        cell_boxes = [[(s.y, s.bottom, s.x, s.right) for s in row] for row in lattice.cells]
        relay = find_relay_labels(self._ocr, gray, cell_boxes)
        hints = read_cells(
            self._ocr, rois, allow_multi_digits=False, max_value=lattice.size, relay_labels=relay
        )
        board = ChainSudokuBoard(hints=hints, links=read_links(gray, lattice))

        if debug_dir:
            _save_debug(img_array, lattice, board, Path(debug_dir))
        return board

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = ChainSudokuBoard(**data.grid)
        except Exception:  # noqa: BLE001 - any malformed grid is invalid
            return False

        def shaped(grid: list[list[int]], rows: int, cols: int, hi: int) -> bool:
            return len(grid) == rows and all(
                len(r) == cols and all(0 <= v <= hi for v in r) for r in grid
            )

        n = board.size
        links = board.links.model_dump()
        return (
            MIN_SIZE <= n <= MAX_SIZE
            and shaped(board.hints, n, n, n)
            and all(shaped(links[d], *_shape(d, n), 3) for d in _DIRS)
        )


_STYLE_GLYPH = {1: "B", 2: "G", 3: "W"}


def _save_debug(image: NDArray, lattice: SquareLattice, board: ChainSudokuBoard, out: Path) -> None:
    """``04_cells.png``: the lattice as a (2N-1) x (2N-1) grid of alternating cell
    and gap bands, each cell labelled with its given and each gap with its link
    style (B / G / W; a corner gap as ``\\`` and ``/`` with their styles)."""
    cells = lattice.cells
    n = lattice.size
    v_lines: list[int] = []
    h_lines: list[int] = []
    for i in range(n):
        v_lines += [int(np.median([row[i].x for row in cells])), int(np.median([row[i].right for row in cells]))]
        h_lines += [int(np.median([s.y for s in cells[i]])), int(np.median([s.bottom for s in cells[i]]))]
    span = 2 * n - 1
    links = board.links
    labels: list[list[str | None]] = [[None] * span for _ in range(span)]
    for r in range(n):
        for c in range(n):
            labels[2 * r][2 * c] = str(board.hints[r][c]) if board.hints[r][c] else None
            if c < n - 1:
                labels[2 * r][2 * c + 1] = _STYLE_GLYPH.get(links.h[r][c])
            if r < n - 1:
                labels[2 * r + 1][2 * c] = _STYLE_GLYPH.get(links.v[r][c])
            if r < n - 1 and c < n - 1:
                corner = "".join(
                    f"{mark}{_STYLE_GLYPH[s]}"
                    for mark, s in (("\\", links.dr[r][c]), ("/", links.dl[r][c]))
                    if s
                )
                labels[2 * r + 1][2 * c + 1] = corner or None
    grid = BoardGrid(warped=image, h_lines=h_lines, v_lines=v_lines)
    save_cell_labels(grid, labels, out / "04_cells.png")
