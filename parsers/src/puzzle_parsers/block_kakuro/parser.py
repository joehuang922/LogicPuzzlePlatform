"""Block Kakuro (ブロック足し算クロス, type 62): kakuro plus blocks.

The grid, the clue cells and their numbers are read exactly as kakuro (triangle
style, see ``kakuro/parser.py``). A block is a rectangle of empty cells outlined
with thick lines, its digit total printed small in the bottom-right corner of
its bottom-right cell. Blocks may overlap, so their outlines cross inside other
blocks; an overlap's inner box, and the magazine's prize-answer boxes (□), carry
no number and are not blocks.

1. Thick lines: the shared ``classify_border_thickness`` with the clue cells
   ``outside``. A solid black triangle beside a thin line reads as a wide line
   (measured, every clue cell's edge came out thick and most block outlines
   thin), and block walls only ever border empty cells; a block side running
   along a clue cell may end there.
2. Block sums: the bottom-right corner of every empty cell, read with EasyOCR
   (``cell_ocr.read_cells``); a blank corner reads 0.
3. Rectangles: for each sum, the rectangle of 2 to 9 empty cells ending at
   that cell whose four sides are thick and whose size can make the sum. A side along a clue cell or the board
   border can't be told (painted out, or the border itself), so it neither
   proves nor disproves a candidate; one thin side rules a candidate out.
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import timed
from puzzle_parsers.block_kakuro.models import BlockKakuroBoard, KakuroBlock
from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.grid_utils import classify_border_thickness
from puzzle_parsers.kakuro.models import KakuroCell
from puzzle_parsers.kakuro.parser import KakuroParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.recognition import CellRecognizer, OcrBackend

# A block sum sits in the bottom-right corner of its cell: the crop starts this
# far into the cell (fractions of the cell from its top-left corner) and trims
# CORNER_MARGIN of itself off each side, clear of the block's thick outline.
CORNER_FROM_Y = 0.42
CORNER_FROM_X = 0.38
CORNER_MARGIN = 0.08
MAX_BLOCK_CELLS = 9
MAX_SUM = 45

# A side's evidence for a candidate rectangle.
_THIN, _THICK, _UNKNOWN = 0, 1, 2


def _sum_range(n: int) -> tuple[int, int]:
    return n * (n + 1) // 2, n * (19 - n) // 2


class BlockKakuroParser(KakuroParser):
    puzzle_type = "block-kakuro"

    def __init__(
        self,
        recognizer: CellRecognizer | None = None,
        ocr_backend: OcrBackend | None = None,
        **kwargs,
    ) -> None:
        super().__init__(recognizer=recognizer, **kwargs)
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def _parse_image(
        self, img_array: np.ndarray, debug_dir: str | None = None
    ) -> BlockKakuroBoard:
        geom, gray, cells = self._read_board(img_array, debug_dir=debug_dir)
        with timed("block kakuro walls"):
            h_walls, v_walls = classify_border_thickness(
                gray,
                geom,
                debug_dir=debug_dir,
                outside=[[cell.type == "clue" for cell in row] for row in cells],
            )
        with timed("block kakuro sums"):
            sums = self._read_sums(gray, geom, cells)
        blocks = _find_blocks(cells, h_walls, v_walls, sums)
        if debug_dir:
            _save_overlay(geom, blocks, Path(debug_dir) / "05_blocks.png")
        return BlockKakuroBoard(cells=cells, blocks=blocks)

    def _read_sums(
        self, gray: NDArray, geom: BoardGrid, cells: list[list[KakuroCell]]
    ) -> list[list[int]]:
        """Each empty cell's corner number (0 for none); clue cells blank."""
        H, V = geom.h_lines, geom.v_lines
        blank = np.full((10, 10), 255, dtype=np.uint8)
        crops = []
        for r in range(geom.rows):
            row = []
            for c in range(geom.cols):
                if cells[r][c].type != "empty":
                    row.append(blank)
                    continue
                y1 = H[r] + (H[r + 1] - H[r]) * CORNER_FROM_Y
                x1 = V[c] + (V[c + 1] - V[c]) * CORNER_FROM_X
                row.append(crop_cell(gray, y1, H[r + 1], x1, V[c + 1], margin=CORNER_MARGIN))
            crops.append(row)
        return read_cells(self._ocr, crops, allow_multi_digits=True, max_value=MAX_SUM)

    def to_json(self, board: BlockKakuroBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = BlockKakuroBoard(**data.grid)
        except ValueError:  # pydantic.ValidationError
            return False
        rows = len(board.cells)
        cols = len(board.cells[0]) if rows else 0
        if rows < 2 or cols < 2 or any(len(row) != cols for row in board.cells):
            return False
        return all(
            b.top + b.rows <= rows
            and b.left + b.cols <= cols
            and 1 <= b.sum <= MAX_SUM
            and all(
                board.cells[r][c].type == "empty"
                for r in range(b.top, b.top + b.rows)
                for c in range(b.left, b.left + b.cols)
            )
            for b in board.blocks
        )


def _find_blocks(
    cells: list[list[KakuroCell]],
    h_walls: list[list[int]],
    v_walls: list[list[int]],
    sums: list[list[int]],
) -> list[KakuroBlock]:
    rows, cols = len(cells), len(cells[0])

    def empty(r: int, c: int) -> bool:
        return 0 <= r < rows and 0 <= c < cols and cells[r][c].type == "empty"

    def h_edge(r: int, c: int) -> int:
        """The line between (r - 1, c) and (r, c)."""
        if not (empty(r - 1, c) and empty(r, c)):
            return _UNKNOWN
        return _THICK if h_walls[r - 1][c] else _THIN

    def v_edge(r: int, c: int) -> int:
        """The line between (r, c - 1) and (r, c)."""
        if not (empty(r, c - 1) and empty(r, c)):
            return _UNKNOWN
        return _THICK if v_walls[r][c - 1] else _THIN

    blocks: list[KakuroBlock] = []
    for br in range(rows):
        for bc in range(cols):
            total = sums[br][bc]
            if total <= 0 or not empty(br, bc):
                continue
            best: tuple[tuple[int, int], KakuroBlock] | None = None
            for top in range(br, max(-1, br - MAX_BLOCK_CELLS), -1):
                for left in range(bc, max(-1, bc - MAX_BLOCK_CELLS), -1):
                    n_rows, n_cols = br - top + 1, bc - left + 1
                    if n_rows * n_cols > MAX_BLOCK_CELLS:
                        break
                    if not all(empty(r, c) for r in range(top, br + 1) for c in range(left, bc + 1)):
                        break
                    sides = [h_edge(top, c) for c in range(left, bc + 1)]
                    sides += [h_edge(br + 1, c) for c in range(left, bc + 1)]
                    sides += [v_edge(r, left) for r in range(top, br + 1)]
                    sides += [v_edge(r, bc + 1) for r in range(top, br + 1)]
                    if _THIN in sides:
                        continue
                    lo, hi = _sum_range(n_rows * n_cols)
                    if not lo <= total <= hi:
                        continue
                    # The rectangle most of whose sides were seen thick.
                    score = (sides.count(_THICK), -n_rows * n_cols)
                    if best is None or score > best[0]:
                        best = (score, KakuroBlock(top=top, left=left, rows=n_rows, cols=n_cols, sum=total))
            if best is not None and best[1].rows * best[1].cols == 1:
                # A one-cell block would be a given digit, which the puzzle never
                # prints; Q130's prize-answer box (□, an inset square read as four
                # thick sides, its corner read as a 3) is one.
                print(f"  [block kakuro] sum {total} at R{br + 1}C{bc + 1}: one-cell box, not a block")
            elif best is not None:
                blocks.append(best[1])
            else:
                print(f"  [block kakuro] sum {total} at R{br + 1}C{bc + 1}: no outlined rectangle")
    return blocks


def _save_overlay(geom: BoardGrid, blocks: list[KakuroBlock], path: Path) -> None:
    """Each block's cells labelled with its sum (unlabelled cells are in no block)."""
    labels: list[list[str | None]] = [[None] * geom.cols for _ in range(geom.rows)]
    for b in blocks:
        for r in range(b.top, b.top + b.rows):
            for c in range(b.left, b.left + b.cols):
                labels[r][c] = f"{labels[r][c]}+{b.sum}" if labels[r][c] else str(b.sum)
    save_cell_labels(geom, labels, path)
