"""Nikuzuke parser.

The board: dashed grid, number clues, and gray skeleton lines from cell centre
to cell centre (8-way steps, two diagonals of one corner crossing as an X).

- **Skeletons:** every pair of 8-neighbouring cells is tested by sampling the
  blurred board along the centre-to-centre segment, skipping its middle (the
  dashed line an orthogonal step crosses, the corner a diagonal one passes).
  The segment is present when every sample is dark: a skeleton covers the whole
  segment, while a digit or a dash covers a few samples at most. The segments
  are written as paths with the same greedy walk as the web editor
  (``segments_to_paths``, a port of ``segmentsToPaths`` in ``nikuzukeRules.ts``).
- **Clues:** the shared EasyOCR reader. A skeleton may run over a digit (the
  example's 3, puzzle 2's 8), so before OCR the parser whitens the skeleton's
  mid-gray pixels along the found segments, keeping the black digit ink.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING

import cv2
import numpy as np
from numpy.typing import NDArray
from PIL import Image

from puzzle_parsers.base import PuzzleParser
from puzzle_parsers.cell_ocr import crop_cell, read_cells
from puzzle_parsers.debug_overlay import save_cell_labels
from puzzle_parsers.models import PuzzleData
from puzzle_parsers.nikuzuke.grid_detector import detect_nikuzuke_grid
from puzzle_parsers.nikuzuke.models import NikuzukeBoard

if TYPE_CHECKING:
    from puzzle_parsers.recognition import OcrBackend

Cell = tuple[int, int]
Segment = tuple[Cell, Cell]

# Where along a centre-to-centre segment (0 = one centre, 1 = the other) to sample:
# clear of the centres (a skeleton may end there) and of the middle.
_SAMPLES = [*np.linspace(0.15, 0.4, 6), *np.linspace(0.6, 0.85, 6)]
# Blur (fraction of a cell) to even out the skeletons' halftone.
_BLUR = 0.02
# A sample is dark when it is this far from the paper towards the ink.
_DARK = 0.4
# Skeleton mask width for the OCR clean-up, as a fraction of a cell (lines are ~0.12).
_MASK_WIDTH = 0.32
# Black ink: this fraction of the way from the darkest ink to the paper (digits ~20-30
# gray, skeleton cores ~60-110, their rims darker).
_INK = 0.3
# A black component is a digit when at least this share of it lies outside the mask.
_OUTSIDE = 0.3
# Digit ink under the mask is kept this far (fraction of a cell) from its visible part.
_REACH = 0.22


def _norm(a: Cell, b: Cell) -> Segment:
    return (a, b) if a < b else (b, a)


def segments_to_paths(segments: list[Segment]) -> list[list[list[int]]]:
    """Write segments as paths: the greedy walk of ``segmentsToPaths`` (nikuzukeRules.ts).

    Each walk starts at the reading-order first cell with an odd number of unused
    segments (else the first with any) and steps to the reading-order first unused
    neighbour until stuck.
    """
    uniq = {_norm(a, b) for a, b in segments}
    adj: dict[Cell, list[Cell]] = {}
    for a, b in uniq:
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
    for nbrs in adj.values():
        nbrs.sort()
    cells = sorted(adj)
    used: set[Segment] = set()

    def free(c: Cell) -> list[Cell]:
        return [n for n in adj[c] if _norm(c, n) not in used]

    paths: list[list[list[int]]] = []
    while True:
        start = next((c for c in cells if len(free(c)) % 2 == 1), None) or next(
            (c for c in cells if free(c)), None
        )
        if start is None:
            return paths
        path, cur = [start], start
        while nxt := free(cur):
            used.add(_norm(cur, nxt[0]))
            cur = nxt[0]
            path.append(cur)
        paths.append([list(p) for p in path])


def _centre(h: list[int], v: list[int], cell: Cell) -> tuple[float, float]:
    r, c = cell
    return (v[c] + v[c + 1]) / 2, (h[r] + h[r + 1]) / 2


def find_segments(gray: NDArray, h: list[int], v: list[int]) -> list[Segment]:
    """Skeleton segments between 8-neighbouring cells: dark all along, middle skipped."""
    rows, cols = len(h) - 1, len(v) - 1
    pitch = ((h[-1] - h[0]) / rows + (v[-1] - v[0]) / cols) / 2
    blur = cv2.GaussianBlur(gray, (0, 0), max(pitch * _BLUR, 0.5))
    paper = float(np.percentile(gray, 90))
    ink = float(np.percentile(gray, 1))
    dark = paper - _DARK * (paper - ink)
    height, width = gray.shape[:2]
    found: list[Segment] = []
    for r in range(rows):
        for c in range(cols):
            for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
                rr, cc = r + dr, c + dc
                if not (0 <= rr < rows and 0 <= cc < cols):
                    continue
                (x1, y1), (x2, y2) = _centre(h, v, (r, c)), _centre(h, v, (rr, cc))
                values = [
                    blur[
                        min(height - 1, int(round(y1 + (y2 - y1) * t))),
                        min(width - 1, int(round(x1 + (x2 - x1) * t))),
                    ]
                    for t in _SAMPLES
                ]
                if max(values) < dark:
                    found.append(_norm((r, c), (rr, cc)))
    return found


def remove_skeletons(gray: NDArray, h: list[int], v: list[int], segments: list[Segment]) -> NDArray:
    """The board with the skeletons' gray whitened (black digit ink under them kept)."""
    rows, cols = len(h) - 1, len(v) - 1
    pitch = ((h[-1] - h[0]) / rows + (v[-1] - v[0]) / cols) / 2
    mask = np.zeros_like(gray)
    for a, b in segments:
        p1 = tuple(int(round(x)) for x in _centre(h, v, a))
        p2 = tuple(int(round(x)) for x in _centre(h, v, b))
        cv2.line(mask, p1, p2, 255, max(1, int(round(pitch * _MASK_WIDTH))))
    paper = float(np.percentile(gray, 90))
    ink = float(np.percentile(gray, 1))
    # Black ink under the mask stays only when it belongs to a digit: a component mostly
    # outside the mask (a skeleton's dark rim or crossing lies inside it), and then only
    # near that component's visible part (so a rim that merges into the digit is cut off).
    black = (gray <= ink + _INK * (paper - ink)).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(black, connectivity=8)
    outside = (black > 0) & (mask == 0)
    out_area = np.bincount(labels[outside], minlength=n)
    digit_label = out_area >= _OUTSIDE * np.maximum(stats[:, cv2.CC_STAT_AREA], 1)
    digit_label[0] = False
    digit = digit_label[labels]
    k = max(3, int(round(pitch * _REACH)) * 2 + 1)
    near = cv2.dilate((outside & digit).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))) > 0
    out = gray.copy()
    out[(mask > 0) & ~(digit & near)] = 255
    return out


class NikuzukeParser(PuzzleParser):
    puzzle_type = "nikuzuke"
    locates_board = True

    def __init__(self, ocr_backend: OcrBackend | None = None) -> None:
        self._ocr = ocr_backend

    def _parse(self, image: Image.Image) -> PuzzleData:
        img_array = cv2.cvtColor(np.array(image), cv2.COLOR_RGB2BGR)
        board = self._parse_image(img_array)
        return PuzzleData(puzzle_type=self.puzzle_type, grid=board.model_dump())

    def parse_file(self, image_path: str | Path, debug_dir: str | None = None) -> NikuzukeBoard:
        image_path = Path(image_path)
        img_array = cv2.imread(str(image_path))
        if img_array is None:
            raise ValueError(f"Could not read image: {image_path}")
        return self._parse_image(img_array, debug_dir=debug_dir)

    def _parse_image(self, img_array: np.ndarray, debug_dir: str | None = None) -> NikuzukeBoard:
        geom = detect_nikuzuke_grid(img_array, debug_dir=debug_dir)
        self._board_located(img_array, geom.quad)
        gray = cv2.cvtColor(geom.warped, cv2.COLOR_BGR2GRAY)
        h, v = geom.h_lines, geom.v_lines
        rows, cols = len(h) - 1, len(v) - 1

        segments = find_segments(gray, h, v)
        clean = remove_skeletons(gray, h, v, segments)
        crops = [[crop_cell(clean, h[r], h[r + 1], v[c], v[c + 1]) for c in range(cols)] for r in range(rows)]
        cells = read_cells(self._ocr, crops, allow_multi_digits=True)
        skeletons = segments_to_paths(segments)

        if debug_dir:
            debug = Path(debug_dir)
            cv2.imwrite(str(debug / "04_clean.png"), clean)
            save_cell_labels(geom, [[str(x) if x else None for x in row] for row in cells], debug / "05_cells.png")
            vis = geom.warped.copy()
            for a, b in segments:
                p1 = tuple(int(round(x)) for x in _centre(h, v, a))
                p2 = tuple(int(round(x)) for x in _centre(h, v, b))
                cv2.line(vis, p1, p2, (0, 0, 255), 3)
            cv2.imwrite(str(debug / "06_skeletons.png"), vis)
        return NikuzukeBoard(cells=cells, skeletons=skeletons)

    def validate(self, data: PuzzleData) -> bool:
        if data.puzzle_type != self.puzzle_type:
            return False
        try:
            board = NikuzukeBoard(**data.grid)
            rows = len(board.cells)
            cols = len(board.cells[0]) if rows > 0 else 0
            if rows < 2 or cols < 2:
                return False
            if any(len(row) != cols or any(x < 0 for x in row) for row in board.cells):
                return False
            for path in board.skeletons:
                if len(path) < 2 or any(not (0 <= r < rows and 0 <= c < cols) for r, c in path):
                    return False
                for (r1, c1), (r2, c2) in zip(path, path[1:]):
                    if max(abs(r1 - r2), abs(c1 - c2)) != 1:
                        return False
            # No clues: no puzzle. OCR misses beyond this stay hand-correctable.
            return any(x != 0 for row in board.cells for x in row)
        except Exception:
            return False

    def to_json(self, board: NikuzukeBoard, output_path: str | Path) -> None:
        Path(output_path).write_text(json.dumps(board.model_dump(), indent=4) + "\n")
