"""Unequal sudoku board detection: an N x N lattice of separate squares.

The print draws no grid lines. Each cell is its own outlined square and the
inequality signs sit in the gaps between them, so instead of tracing lines we
find the squares themselves and fit the N x N lattice to them (N from 4 to 9:
the standard 9x9, or a 6x6 mini):

1. Every near-square closed contour is a candidate. An outline yields an inner
   and an outer contour; the cell is measured by the inner one, padded by the
   outline's stroke, because a sign whose tip touches the outline merges into
   the outer contour and would widen the cell into its gap.
2. Board cells share one size. The dominant size (the size most candidates
   agree on within a tolerance) wins; the answer strip, the 1-9 number bar and
   squares cut off at the page edge are a different size and drop out.
3. Squares one pitch apart horizontally or vertically are lattice neighbours.
   A walk over that graph gives each square integer lattice coordinates. A
   board's side N is its component's shorter extent (capped at 9), and the
   parser keeps the fully populated N x N window of the largest component.
   The window must span the component's full height or width, so a board with
   a square missing reads as a board with a hole, not as a smaller board. A
   few holes (an outline too faint to close against the gap shading, as calc
   sudoku's board 2) are filled from their row and column: each missing
   square's x is fitted along its lattice row, its y along its column. More
   holes than that fail. Neighbouring
   boards on the same page are separate components (or, if they ever join, one
   wider component whose shorter side is still the board's).

Each square keeps its own measured bounds, so mild perspective and page curl in
photos need no warp: every cell and gap is read where it actually is.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass

import cv2
import numpy as np
from numpy.typing import NDArray

MIN_SIZE = 4
MAX_SIZE = 9
# Candidates within this fraction of the dominant size are board cells.
_SIZE_TOL = 0.15
# Lattice neighbours sit one pitch apart, within this fraction of the pitch.
_NEIGHBOUR_TOL = 0.25
# At most this fraction of a board's squares may be missing (filled in).
_MAX_HOLES = 0.06


@dataclass(frozen=True)
class Square:
    x: int
    y: int
    w: int
    h: int

    @property
    def cx(self) -> float:
        return self.x + self.w / 2

    @property
    def cy(self) -> float:
        return self.y + self.h / 2

    @property
    def right(self) -> int:
        return self.x + self.w

    @property
    def bottom(self) -> int:
        return self.y + self.h


@dataclass
class SquareLattice:
    # cells[r][c]: the square of row r, column c
    cells: list[list[Square]]
    cell_size: float
    pitch: float

    @property
    def size(self) -> int:
        """N, the board's side."""
        return len(self.cells)

    def quad(self) -> NDArray:
        """Board corners (tl, tr, br, bl) in image coordinates."""
        tl, tr = self.cells[0][0], self.cells[0][-1]
        bl, br = self.cells[-1][0], self.cells[-1][-1]
        return np.array(
            [[tl.x, tl.y], [tr.right, tr.y], [br.right, br.bottom], [bl.x, bl.bottom]],
            dtype=np.float32,
        )


def find_squares(gray: NDArray) -> list[Square]:
    """Every outlined near-square on the page, one per outline."""
    h_img, w_img = gray.shape[:2]
    span = max(h_img, w_img)
    binv = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 51, 15
    )
    contours, _ = cv2.findContours(binv, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    candidates: list[Square] = []
    for contour in contours:
        x, y, w, h = cv2.boundingRect(contour)
        # A board fills at most the page; a cell is at least ~1/80 of it, and at
        # most ~1/4 (a 4x4 mini filling the page).
        if min(w, h) < span / 80 or max(w, h) > span / 4:
            continue
        if not 0.8 < w / h < 1.25:
            continue
        if cv2.contourArea(contour) < 0.8 * w * h:
            continue
        candidates.append(Square(x, y, w, h))

    # An outline gives two contours: its inner edge and its outer edge. Measure
    # each cell by the inner edge: a sign whose tip touches the outline merges
    # into the outer contour and widens it, but can't reach the inside. Pair
    # each inner square with the next larger one around it (same centre,
    # similar size; a digit's hole is far smaller and stays separate).
    candidates.sort(key=lambda s: s.w * s.h)
    inner: list[Square] = []
    outer: list[Square | None] = []
    for s in candidates:
        for i, k in enumerate(inner):
            if abs(s.cx - k.cx) < k.w / 3 and abs(s.cy - k.cy) < k.h / 3 and s.w < 1.35 * k.w:
                if outer[i] is None:
                    outer[i] = s
                break
        else:
            inner.append(s)
            outer.append(None)

    # Pad inner edges by the outline's stroke, measured where both contours are
    # clean (a touching sign makes the outer one lopsided).
    strokes = [
        (o.w - k.w + o.h - k.h) / 4
        for k, o in zip(inner, outer)
        if o is not None and abs((o.w - k.w) - (o.h - k.h)) <= 4
    ]
    stroke = int(round(float(np.median(strokes)))) if strokes else 0
    return [Square(s.x - stroke, s.y - stroke, s.w + 2 * stroke, s.h + 2 * stroke) for s in inner]


def _dominant_size(squares: list[Square]) -> float:
    sizes = np.array([(s.w + s.h) / 2 for s in squares], dtype=float)
    counts = [int(np.sum(np.abs(sizes - s) < _SIZE_TOL * s)) for s in sizes]
    return float(sizes[int(np.argmax(counts))])


def detect_lattice(gray: NDArray) -> SquareLattice:
    """Find the N x N lattice of cell squares (4 <= N <= 9), or raise ValueError."""
    squares = find_squares(gray)
    least = MIN_SIZE * MIN_SIZE
    if len(squares) < least:
        raise ValueError(f"unequal_sudoku: found {len(squares)} squares, need at least {least}")
    size = _dominant_size(squares)
    cells = [s for s in squares if abs((s.w + s.h) / 2 - size) < _SIZE_TOL * size]
    if len(cells) < least:
        raise ValueError(
            f"unequal_sudoku: only {len(cells)} squares of the board's cell size ({size:.0f}px)"
        )

    centres = np.array([(s.cx, s.cy) for s in cells])
    dist = np.sqrt(((centres[:, None] - centres[None]) ** 2).sum(-1))
    np.fill_diagonal(dist, np.inf)
    pitch = float(np.median(dist.min(axis=1)))
    tol = _NEIGHBOUR_TOL * pitch

    # Lattice coordinates by walking neighbour steps.
    steps = ((1, 0), (-1, 0), (0, 1), (0, -1))
    coords: dict[int, tuple[int, int]] = {}
    best: dict[tuple[int, int], int] = {}
    best_side = 0
    best_count = 0
    for start in range(len(cells)):
        if start in coords:
            continue
        component = {start: (0, 0)}
        coords[start] = (0, 0)
        queue = deque([start])
        while queue:
            i = queue.popleft()
            ci, cj = component[i]
            for di, dj in steps:
                tx = centres[i, 0] + dj * pitch
                ty = centres[i, 1] + di * pitch
                d = np.hypot(centres[:, 0] - tx, centres[:, 1] - ty)
                j = int(np.argmin(d))
                if d[j] < tol and j not in coords:
                    coords[j] = component[j] = (ci + di, cj + dj)
                    queue.append(j)
        by_pos: dict[tuple[int, int], int] = {}
        for idx, pos in component.items():
            by_pos.setdefault(pos, idx)
        side = _board_side(by_pos)
        if side < MIN_SIZE:
            continue
        window = _full_window(by_pos, side)
        if window is not None and len(by_pos) > best_count:
            best_side, best_count = side, len(by_pos)
            best = {
                (r, c): by_pos.get((window[0] + r, window[1] + c), -1)
                for r in range(side)
                for c in range(side)
            }

    if not best:
        raise ValueError("unequal_sudoku: no complete square lattice of cell squares found")
    grid: list[list[Square | None]] = [
        [cells[best[(r, c)]] if best[(r, c)] >= 0 else None for c in range(best_side)]
        for r in range(best_side)
    ]
    return SquareLattice(cells=_fill_holes(grid), cell_size=size, pitch=pitch)


def _fill_holes(grid: list[list[Square | None]]) -> list[list[Square]]:
    """Each missing square, fitted from its lattice row (x) and column (y)."""
    n = len(grid)
    out: list[list[Square]] = []
    for r in range(n):
        row: list[Square] = []
        for c in range(n):
            s = grid[r][c]
            if s is None:
                across = [(j, q) for j, q in enumerate(grid[r]) if q is not None]
                down = [(i, grid[i][c]) for i in range(n) if grid[i][c] is not None]
                fx = np.polyfit([j for j, _ in across], [q.x for _, q in across], 1)
                fy = np.polyfit([i for i, _ in down], [q.y for _, q in down], 1)
                w = int(np.median([q.w for _, q in across]))
                h = int(np.median([q.h for _, q in down]))
                s = Square(int(round(np.polyval(fx, c))), int(round(np.polyval(fy, r))), w, h)
            row.append(s)
        out.append(row)
    return out


def _board_side(by_pos: dict[tuple[int, int], int]) -> int:
    """N for a component: its shorter extent, capped at the largest board."""
    rows = [p[0] for p in by_pos]
    cols = [p[1] for p in by_pos]
    return min(max(rows) - min(rows) + 1, max(cols) - min(cols) + 1, MAX_SIZE)


def _full_window(by_pos: dict[tuple[int, int], int], side: int) -> tuple[int, int] | None:
    """Top-left of the side x side window holding the most squares, if it is complete
    but for a few holes (at most _MAX_HOLES of its squares, each with squares on both
    its row and its column to fit it from)."""
    holes = int(_MAX_HOLES * side * side)
    if len(by_pos) < side * side - holes:
        return None
    rows = [p[0] for p in by_pos]
    cols = [p[1] for p in by_pos]
    best, best_count = None, -1
    for r0 in range(min(rows), max(rows) - side + 2):
        for c0 in range(min(cols), max(cols) - side + 2):
            count = sum(
                (r0 + r, c0 + c) in by_pos for r in range(side) for c in range(side)
            )
            if count > best_count:
                best, best_count = (r0, c0), count
    if best is None or best_count < side * side - holes:
        return None
    r0, c0 = best
    for r in range(side):
        if sum((r0 + r, c0 + c) in by_pos for c in range(side)) < 2:
            return None
    for c in range(side):
        if sum((r0 + r, c0 + c) in by_pos for r in range(side)) < 2:
            return None
    return best
