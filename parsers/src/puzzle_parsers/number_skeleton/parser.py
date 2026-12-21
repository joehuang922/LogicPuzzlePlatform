"""Number Skeleton (Nansuke) parser: blocks from the grid, the number list by Gemini.

``grid_detector`` finds the grid and which squares are black blocks. The number
list beside the board is printed text grouped under digit-count headers, not cell
clues, so it goes to Gemini in one call (cell OCR doesn't apply). The crop is the
page left of the board, kept to the board's height so a neighbouring puzzle's list
stays out; when that holds no list, the area below the board is tried. The
slot/number count check in the editor and API catches a dropped or merged entry.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.number_skeleton.grid_detector import NumberSkeletonGeometry, detect_number_skeleton_grid
from puzzle_parsers.number_skeleton.models import NumberSkeletonBoard
from puzzle_parsers.recognition import CellRecognizer, GeminiRecognizer

DIGITS = re.compile(r"^[0-9]+$")

NUMBER_LIST_PROMPT = """This image is part of a page with a Japanese number-fill puzzle (ナンスケ,
Nansuke). It shows the puzzle's number list: numbers of 2 or more digits, grouped under small
boxed headers (a white digit on a black square such as 2, 3, 4, 5) that give each group's
digit count. A group's numbers can be printed in one or more columns.

Return a JSON array with every listed number as a string, in print order (group by group;
within a group, each column top to bottom, columns left to right):
["15", "35", "153", "402", "1353"]

Rules:
- Copy each number's digits exactly, including any 0.
- Skip the boxed headers, the large puzzle number with its face icon, page numbers, and any
  text that is not a listed number.
- If the image shows no number list, return [].
- Return only the JSON array."""

# The list crop beside the board: from this many cells above its top to this many
# below its bottom (a neighbouring puzzle's list ends about a cell away).
ABOVE_CELLS = 0.5
BELOW_CELLS = 0.8


class NumberSkeletonParser(PuzzleParser):
    puzzle_type = "number-skeleton"
    locates_board = True

    def __init__(self, recognizer: CellRecognizer | None = None, **kwargs) -> None:
        self._recognizer = recognizer or GeminiRecognizer(**kwargs)

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.canon())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> NumberSkeletonBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> NumberSkeletonBoard:
        geom = detect_number_skeleton_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        return NumberSkeletonBoard(cells=geom.cells, numbers=self._read_numbers(img_array, geom))

    def _read_numbers(self, img_array: np.ndarray, geom: NumberSkeletonGeometry) -> list[str]:
        """Gemini reads the list left of the board, else below it."""
        for crop in list_crops(img_array, geom):
            rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
            numbers = numbers_from_response(self._recognizer.recognize_image(Image.fromarray(rgb), NUMBER_LIST_PROMPT))
            if numbers:
                return numbers
        return []

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = NumberSkeletonBoard(**data.grid)
        except Exception:
            return False
        return not format_problems(board)

    def to_json(self, board: NumberSkeletonBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.canon(), indent=4) + "\n")


def list_crops(img_array: np.ndarray, geom: NumberSkeletonGeometry) -> list[np.ndarray]:
    """Where the list may be: left of the board (the magazine layout), then below it."""
    h, w = img_array.shape[:2]
    quad = geom.quad
    rows = len(geom.cells)
    cols = len(geom.cells[0])
    top, bottom = float(quad[:, 1].min()), float(quad[:, 1].max())
    left, right = float(quad[:, 0].min()), float(quad[:, 0].max())
    cell_h = (bottom - top) / rows
    cell_w = (right - left) / cols
    crops = []
    if left > 2 * cell_w:
        list_top = int(max(0, top - ABOVE_CELLS * cell_h))
        list_bottom = int(min(h, bottom + BELOW_CELLS * cell_h))
        crops.append(img_array[list_top:list_bottom, : int(left)])
    if h - bottom > 2 * cell_h:
        crops.append(img_array[int(bottom):, :])
    return crops


def numbers_from_response(raw: object) -> list[str]:
    """Gemini's JSON array as digit strings; spaces dropped, anything else skipped."""
    if isinstance(raw, dict):
        raw = raw.get("numbers", [])
    if not isinstance(raw, list):
        return []
    out = []
    for item in raw:
        if isinstance(item, bool) or not isinstance(item, (str, int)):
            continue
        text = re.sub(r"\s+", "", str(item))
        if DIGITS.match(text):
            out.append(text)
    return out


def slot_lengths(cells: list[list[int]]) -> Counter:
    """Count of slots (maximal across/down runs of 2+ white cells) by length."""
    out: Counter = Counter()
    rows = len(cells)
    cols = len(cells[0]) if rows else 0
    lines = [[cells[r][c] for c in range(cols)] for r in range(rows)]
    lines += [[cells[r][c] for r in range(rows)] for c in range(cols)]
    for line in lines:
        run = 0
        for v in line + [0]:
            if v == 1:
                run += 1
            else:
                if run >= 2:
                    out[run] += 1
                run = 0
    return out


def format_problems(board: NumberSkeletonBoard) -> list[str]:
    """What the editor and the API's semanticChecks refuse."""
    cells = board.cells
    if not cells or not cells[0]:
        return ["No cells"]
    cols = len(cells[0])
    if any(len(row) != cols or any(v not in (0, 1) for v in row) for row in cells):
        return ["cells must be a rectangle of 0/1"]
    problems = []
    for i, n in enumerate(board.numbers):
        if not DIGITS.match(n):
            problems.append(f'Number {i + 1} "{n}" must be digits only')
        elif len(n) < 2:
            problems.append(f'Number {i + 1} "{n}" is under 2 digits')
    counts = Counter(len(n) for n in board.numbers)
    slots = slot_lengths(cells)
    for n in sorted(set(counts) | set(slots)):
        if counts[n] != slots[n]:
            problems.append(f"{slots[n]} slots of length {n} but {counts[n]} numbers of {n} digits")
    return problems
