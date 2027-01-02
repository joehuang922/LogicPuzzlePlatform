"""Icebarn parser: ice by the shared light-grey test, arrows by the ink across each cell edge,
IN and OUT by the black tags across the border. No OCR."""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_fill import shaded_cells
from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.icebarn.grid_detector import detect_icebarn_grid
from puzzle_parsers.icebarn.models import IcebarnArrows, IcebarnBoard, IcebarnOpening
from puzzle_parsers.models import PuzzleData

# Keeps the thick outline of an ice area out of its cells' crops.
ICE_MARGIN = 0.12

# An arrow is ~0.6 of a cell long, centred on the edge it crosses. The patch around an edge is
# sampled with the arrow's axis along x; distances below are in cells from its middle.
_ALONG = np.linspace(-0.4, 0.4, 81)
_ACROSS = np.linspace(-0.2, 0.2, 41)
# Ink is darker than this fraction of the patch's paper (the ice halftone stays above it).
_INK_RATIO = 0.5
# The shaft's stretch on both sides, clear of the edge's own line.
_SHAFT_FROM, _SHAFT_TO, _SHAFT_HALF_WIDTH = 0.07, 0.24, 0.07
# Share of that stretch with ink: 1.0 on every sample arrow, at most 0.4 elsewhere.
SHAFT_MIN = 0.7
# Where a head would be.
_HEAD_FROM, _HEAD_TO = 0.1, 0.34

SIDES = ("top", "right", "bottom", "left")
# Tags are looked for on a copy of the board with this many pixels a cell and a cell around it.
_TAG_CELL = 60
_TAG_DARK = 110
# A tag is dark both outside and inside the border: at least 0.28 on the samples, other places
# at most 0.1 (a clean border has nothing outside it).
TAG_MIN = 0.2


class IcebarnParser(PuzzleParser):
    puzzle_type = "icebarn"
    locates_board = True

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> IcebarnBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> IcebarnBoard:
        grid = detect_icebarn_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, grid.quad)
        rows, cols = grid.rows, grid.cols
        cells = shaded_cells([[_cell(grid, r, c) for c in range(cols)] for r in range(rows)])
        arrows = IcebarnArrows(
            h=[[read_arrow(grid, 2 * r + 1, 2 * c + 2) for c in range(cols - 1)] for r in range(rows)],
            v=[[read_arrow(grid, 2 * r + 2, 2 * c + 1) for c in range(cols)] for r in range(rows - 1)],
        )
        entry, out = find_tags(img_array, grid)

        if debug_dir:
            labels = [
                [
                    ("#" if x else "")
                    + ("", ">", "<")[arrows.h[r][c] if c < cols - 1 else 0]
                    + ("", "v", "^")[arrows.v[r][c] if r < rows - 1 else 0]
                    or None
                    for c, x in enumerate(row)
                ]
                for r, row in enumerate(cells)
            ]
            save_cell_labels(grid, labels, Path(debug_dir) / "04_cells.png")
        return IcebarnBoard(cells=cells, arrows=arrows, entry=entry, out=out)

    def validate(self, data: PuzzleData) -> bool:
        """Arrows that fit the cells, and IN and OUT at two places on the border."""
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = IcebarnBoard(**data.grid)
        except Exception:
            return False
        rows, cols = len(board.cells), len(board.cells[0]) if board.cells else 0

        def fits(grid: list[list[int]], height: int, width: int, top: int) -> bool:
            return len(grid) == height and all(len(row) == width and all(0 <= x <= top for x in row) for row in grid)

        def on_board(o: IcebarnOpening) -> bool:
            return 0 <= o.index < (cols if o.side in ("top", "bottom") else rows)

        return (
            rows >= 2
            and cols >= 2
            and fits(board.cells, rows, cols, 1)
            and fits(board.arrows.h, rows, cols - 1, 2)
            and fits(board.arrows.v, rows - 1, cols, 2)
            and on_board(board.entry)
            and on_board(board.out)
            and board.entry != board.out
        )


def _cell(grid: BoardGrid, r: int, c: int) -> NDArray:
    h, v = grid.h_lines, grid.v_lines
    return crop_cell(grid.warped_gray, h[r], h[r + 1], v[c], v[c + 1], margin=ICE_MARGIN)


def probe_arrow(grid: BoardGrid, dr: int, dc: int) -> tuple[float, float]:
    """How much of a shaft crosses the edge at a doubled coordinate, and how much more ink
    there is where a head pointing right or down would be than at the other end."""
    x, y = grid.point(dr, dc)
    along, across = np.meshgrid(_ALONG, _ACROSS)
    dx, dy = (along, across) if dr % 2 else (across, along)
    xs, ys = x + dx * grid.cell_w, y + dy * grid.cell_h
    patch = cv2.remap(
        grid.warped_gray, xs.astype(np.float32), ys.astype(np.float32), cv2.INTER_LINEAR, borderValue=255
    )
    ink = patch < _INK_RATIO * np.percentile(patch, 90)
    off = np.abs(_ALONG)
    shaft = ink[np.abs(_ACROSS) <= _SHAFT_HALF_WIDTH].any(axis=0)[(off >= _SHAFT_FROM) & (off <= _SHAFT_TO)]
    ahead, behind = (ink[:, (_ALONG * s > _HEAD_FROM) & (_ALONG * s < _HEAD_TO)].mean() for s in (1, -1))
    return float(shaft.mean()), float(ahead - behind)


def read_arrow(grid: BoardGrid, dr: int, dc: int) -> int:
    """0 = no arrow, 1 = right or down, 2 = left or up."""
    shaft, lean = probe_arrow(grid, dr, dc)
    if shaft < SHAFT_MIN:
        return 0
    return 1 if lean > 0 else 2


def probe_tags(image: NDArray, grid: BoardGrid) -> list[tuple[float, float, IcebarnOpening]]:
    """Every border place with how dark it is across the border and how wide the dark part is at
    its outer end, in cells; darkest first. ``image`` is the photo: tags reach out of the board."""
    gray = image if image.ndim == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    u = _TAG_CELL
    w, h = grid.cols * u, grid.rows * u
    corners = np.float32([[u, u], [u + w, u], [u + w, u + h], [u, u + h]])
    matrix = cv2.getPerspectiveTransform(np.float32(grid.quad), corners)
    framed = cv2.warpPerspective(gray, matrix, (w + 2 * u, h + 2 * u), borderValue=255)
    found = []
    for turn, side in enumerate(SIDES):
        dark = np.rot90(framed, turn) < _TAG_DARK  # this side is now on top
        places = grid.cols if side in ("top", "bottom") else grid.rows
        for i in range(places):
            # Half a cell out to half a cell in; a turn of 180 or 270 degrees reverses the order.
            at = i if turn < 2 else places - 1 - i
            strip = dark[u // 2 : u + u // 2, u + at * u : 2 * u + at * u]
            middle = strip[:, u // 4 : -u // 4]
            outside, inside = middle[u // 10 : 13 * u // 30], middle[17 * u // 30 : 9 * u // 10]
            ends = [np.ptp(np.flatnonzero(row)) / u if row.any() else 0.0 for row in strip[u // 15 : 3 * u // 20]]
            score = float(min(outside.mean(), inside.mean()))
            found.append((score, float(np.mean(ends)), IcebarnOpening(side=side, index=i)))
    return sorted(found, key=lambda tag: -tag[0])


def find_tags(image: NDArray, grid: BoardGrid) -> tuple[IcebarnOpening, IcebarnOpening]:
    """IN and OUT. OUT's point is outside the board, where IN still has its full width.

    Short of two tags, both are put at one place: the editor won't save that, so it gets looked at.
    """
    tags = [tag for tag in probe_tags(image, grid) if tag[0] >= TAG_MIN][:2]
    if len(tags) < 2:
        place = tags[0][2] if tags else IcebarnOpening(side="top", index=0)
        return place, place
    wide, narrow = sorted(tags, key=lambda tag: -tag[1])
    return wide[2], narrow[2]
