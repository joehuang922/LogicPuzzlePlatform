"""Grid and clue-cell geometry for color nonograms.

Nonogram's detector looks for long dark lines, but here the clue numbers sit on solid
colored blocks beside the grid, which pass for lines (the sample read 30x25). Instead:

1. **Playable grid.** Its cells are the only ones closed by solid lines on all four
   sides; the clue areas are ruled with dashes, which leak. So the paper-colored
   connected regions of one common, square size are the playable cells, and linking
   neighbours gives the lattice, with no line fitting.
2. **Warp.** A homography through the cell centres makes the grid upright, with the clue
   areas beside it.
3. **Clue areas.** Beside the grid the page curls, so the clue cells aren't quite the
   grid's size and lean more the further out they are. Each area's ruling is followed
   outward from the grid on the edges between its cells, as a smooth surface.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass

import cv2
import numpy as np
from numpy.typing import NDArray

from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.grid_utils import ink_intensity

# Cell size of the warped image, in px.
CELL = 64
# A playable cell's area against the board's typical cell.
_SIZE_TOLERANCE = 0.3
# A pixel is paper when it has at least this share of the white around it.
_PAPER_SHARE = 0.92
# A row or column of the lattice is real when this share of its cells was found.
_LINE_SHARE = 0.5
# A clue cell is colored when its darkest channel is below this share of the page's white.
FILLED_BELOW = 0.75


@dataclass
class ColorNonogramGeometry:
    warped: NDArray  # BGR; the playable grid is upright with CELL-px cells
    rows: int
    cols: int
    origin: tuple[int, int]  # x, y of the playable grid's top-left corner in ``warped``
    # Corners of the clue cells in ``warped``: [line, step outward from the grid] -> x, y.
    row_corners: NDArray
    col_corners: NDArray
    quad: NDArray  # the puzzle's corners (clue areas included) in the input image


def _closed_cells(image: NDArray) -> NDArray:
    """(x, y, size) of the square, closed, paper-colored regions of the commonest size."""
    ink = ink_intensity(image)
    side = max(image.shape[:2])
    # The white around a pixel: the brightest nearby, not the mean, which the clue blocks
    # beside the grid pull down until the thin lines next to them pass for paper.
    k = max(15, side // 60) | 1
    white = cv2.blur(cv2.dilate(cv2.blur(ink, (3, 3)), np.ones((k, k), np.uint8)).astype(np.float32), (k, k))
    paper = (ink > _PAPER_SHARE * white).astype(np.uint8)
    _, _, stats, centres = cv2.connectedComponentsWithStats(paper, connectivity=4)
    w, h, area = (stats[:, i].astype(float) for i in (cv2.CC_STAT_WIDTH, cv2.CC_STAT_HEIGHT, cv2.CC_STAT_AREA))
    ok = (np.minimum(w, h) > 6) & (area > 0.6 * w * h) & (w < 1.35 * h) & (h < 1.35 * w) & (w < side / 12)
    if not ok.any():
        raise ValueError("Could not find the grid: no closed cells")
    size = np.sqrt(w * h)[ok]
    # The size most cells share, weighted by area so specks don't outvote cells.
    near = np.abs(size[None, :] / size[:, None] - 1) < _SIZE_TOLERANCE / 2
    typical = size[int(np.argmax(near.sum(axis=1) * size**2))]
    keep = np.abs(size / typical - 1) < _SIZE_TOLERANCE
    x = stats[ok, cv2.CC_STAT_LEFT] + w[ok] / 2
    y = stats[ok, cv2.CC_STAT_TOP] + h[ok] / 2
    return np.column_stack([x, y, size])[keep]


def _lattice(cells: NDArray) -> tuple[NDArray, NDArray]:
    """(row, col) index and centre of every cell of the largest linked group."""
    pts = cells[:, :2]
    dist = np.linalg.norm(pts[:, None] - pts[None], axis=2)
    np.fill_diagonal(dist, np.inf)
    pitch = float(np.median(dist.min(axis=1)))
    steps = {(0, 1): (pitch, 0), (0, -1): (-pitch, 0), (1, 0): (0, pitch), (-1, 0): (0, -pitch)}

    group: dict[int, tuple[int, int]] = {}
    seen = np.zeros(len(pts), bool)
    for start in range(len(pts)):
        if seen[start]:
            continue
        found = {start: (0, 0)}
        seen[start] = True
        queue = deque([start])
        while queue:
            i = queue.popleft()
            near = np.flatnonzero((dist[i] < 1.4 * pitch) & ~seen)
            for (dr, dc), step in steps.items():
                for j in near:
                    if not seen[j] and np.linalg.norm(pts[j] - pts[i] - step) < 0.35 * pitch:
                        seen[j] = True
                        found[int(j)] = (found[i][0] + dr, found[i][1] + dc)
                        queue.append(int(j))
        if len(found) > len(group):
            group = found

    ids = np.array(list(group))
    index = np.array(list(group.values()))
    # Drop stray rows and columns (a clue cell whose dashes happened to close).
    for axis in (0, 1, 0):
        values, counts = np.unique(index[:, axis], return_counts=True)
        keep = np.isin(index[:, axis], values[counts >= _LINE_SHARE * counts.max()])
        ids, index = ids[keep], index[keep]
    return index - index.min(axis=0), pts[ids]


def _edges(area: NDArray, axis: int) -> NDArray:
    """Mean color step across ``axis`` at every position along it."""
    smooth = cv2.GaussianBlur(area, (5, 5), 0).astype(np.float32)
    step = np.abs(np.diff(smooth, axis=axis)).max(axis=2).mean(axis=1 - axis)
    return np.convolve(np.concatenate([[0.0], step]), np.ones(7) / 7, mode="same")


def _pitch(edges: NDArray, count: int) -> float:
    """Spacing of the first ``count`` borders outward from the grid's edge (index 0)."""
    steps = np.arange(1, count + 1)
    pitches = np.arange(0.85 * CELL, 1.15 * CELL, 0.25)
    scores = [edges[np.minimum(np.round(steps * p).astype(int), len(edges) - 1)].sum() for p in pitches]
    return float(pitches[int(np.argmax(scores))])


def _follow(profiles: list[NDArray], expected: NDArray, outward: NDArray, along: NDArray) -> NDArray:
    """Shift of every border from ``expected``, as the coefficients of ``_surface``.

    ``profiles[n]`` is the edge strength around sample n, which should sit at
    ``expected[n]``. Samples join in order of their distance from the grid, each looked
    for where the ones before it lead, so a lean is followed however far it runs.
    """
    reach = int(0.2 * CELL)
    basis = _surface(outward, along)
    coef = np.zeros(basis.shape[1])
    ridge = np.eye(basis.shape[1]) * 1e-2
    for limit in range(2, int(np.ceil(outward.max())) + 1):
        use = np.flatnonzero(outward <= limit)
        found, weight = np.zeros(len(use)), np.zeros(len(use))
        for m, n in enumerate(use):
            at = int(round(expected[n] + basis[n] @ coef))
            window = profiles[n][max(0, at - reach) : at + reach + 1]
            if len(window):
                found[m] = max(0, at - reach) + int(np.argmax(window)) - expected[n]
                weight[m] = max(0.0, float(window.max() - np.median(window)))
        A = basis[use]
        for _ in range(4):  # drop what the surface doesn't explain, e.g. digit strokes
            coef = np.linalg.solve(A.T @ (A * weight[:, None]) + ridge, A.T @ (weight * found))
            miss = np.abs(found - A @ coef)
            kept = weight > 0
            if kept.any():
                weight[miss > max(3.0, 2.5 * float(np.median(miss[kept])))] = 0
    return coef


def _surface(outward: NDArray, along: NDArray) -> NDArray:
    """Smooth terms of a shift that grows with the distance from the grid.

    ``outward`` is in cells from the grid, ``along`` runs 0..1 down the grid's edge.
    """
    o, a = np.asarray(outward, float) / 10, np.asarray(along, float)
    return np.stack([np.ones_like(o), o, o * o, a * o, a * a * o, a * o * o], axis=-1)


def _clue_corners(area: NDArray, lines: int, depth: int) -> NDArray:
    """(outward, along) px of every clue-cell corner, [line border, step outward].

    ``area`` has the lines on axis 0 and runs outward from the grid on axis 1.
    """
    band = 3  # cells averaged along a border: enough to drown a digit, few enough to lean
    pitch = _pitch(_edges(area[:, : 8 * CELL], 1), min(depth, 6))

    across, expected, outward, along = [], [], [], []
    for top in range(0, lines - band + 1, 2):
        edges = _edges(area[top * CELL : (top + band) * CELL], 1)
        for k in range(1, depth + 1):
            across.append(edges)
            expected.append(k * pitch)
            outward.append(k)
            along.append((top + band / 2) / lines)
    depth_coef = _follow(across, np.array(expected), np.array(outward, float), np.array(along))

    across, expected, outward, along = [], [], [], []
    for k in range(depth):
        edges = _edges(area[:, int(k * pitch) : int((k + 1) * pitch)], 0)
        for i in range(1, lines):
            across.append(edges)
            expected.append(i * CELL)
            outward.append(k + 0.5)
            along.append(i / lines)
    line_coef = _follow(across, np.array(expected, float), np.array(outward), np.array(along))

    i, k = np.mgrid[0 : lines + 1, 0 : depth + 1]
    basis = _surface(k, i / lines)
    return np.stack([k * pitch + basis @ depth_coef, i * CELL + basis @ line_coef], axis=-1)


def ground_color(cell: NDArray) -> NDArray:
    """A clue cell's ground (BGR): the median of a ring around its digit."""
    h, w = cell.shape[:2]
    ring = np.ones((h, w), bool)
    ring[int(0.12 * h) : h - int(0.12 * h), int(0.12 * w) : w - int(0.12 * w)] = False
    return np.median(cell[ring], axis=0)


def _depth(area: NDArray, white: NDArray) -> int:
    """How many cells outward from the grid (axis 1, from index 0) the clue blocks reach.

    Counted on the grid's own pitch, so it can come out one too many; the line readers
    stop at the first paper-white cell anyway.
    """
    lines, most = (n // CELL for n in area.shape[:2])
    for i in range(most):
        cells = (crop_cell(area, r * CELL, (r + 1) * CELL, i * CELL, (i + 1) * CELL) for r in range(lines))
        if not any((ground_color(cell) / white).min() < FILLED_BELOW for cell in cells):
            return i
    return most


def paper_white(cells: NDArray) -> NDArray:
    """The page's white around some empty cells (BGR, never zero)."""
    return np.maximum(np.percentile(cells.reshape(-1, 3), 70, axis=0), 1.0)


def detect_color_nonogram(image: NDArray) -> ColorNonogramGeometry:
    index, centres = _lattice(_closed_cells(image))
    rows, cols = (int(v) + 1 for v in index.max(axis=0))
    if rows < 5 or cols < 5:
        raise ValueError(f"Could not find the grid: only {rows}x{cols} cells line up")

    # Room for clues half the board deep (the most runs a one-color line can hold),
    # half as much again for touching colors.
    pad_x, pad_y = (int(0.75 * n) + 2 for n in (cols, rows))
    origin = (pad_x * CELL, pad_y * CELL)
    target = (index[:, ::-1] + 0.5) * CELL + origin
    H, _ = cv2.findHomography(centres.astype(np.float32), target.astype(np.float32), cv2.RANSAC, 0.25 * CELL)
    if H is None:
        raise ValueError("Could not find the grid: its cells don't line up")
    size = (origin[0] + (cols + 1) * CELL, origin[1] + (rows + 1) * CELL)
    warped = cv2.warpPerspective(image, H, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    x0, y0 = origin
    x1, y1 = x0 + cols * CELL, y0 + rows * CELL
    white = paper_white(crop_cell(warped, y0, y1, x0, x1, margin=0))

    left = crop_cell(warped, y0, y1, 0, x0, margin=0)[:, ::-1]  # outward from the grid
    above = crop_cell(warped, 0, y0, x0, x1, margin=0)[::-1]
    row_depth = _depth(left, white)
    col_depth = _depth(above.transpose(1, 0, 2), white)
    if not row_depth or not col_depth:
        raise ValueError("Could not find colored clues beside the grid")

    left = left[:, : (row_depth + 1) * CELL]
    above = above[: (col_depth + 1) * CELL].transpose(1, 0, 2)
    rc, cc = _clue_corners(left, rows, row_depth), _clue_corners(above, cols, col_depth)
    row_corners = np.stack([x0 - rc[..., 0], y0 + rc[..., 1]], axis=-1)
    col_corners = np.stack([x0 + cc[..., 1], y0 - cc[..., 0]], axis=-1)

    far_x, far_y = row_corners[..., 0].min(), col_corners[..., 1].min()
    corners = np.float32([[[far_x, far_y], [x1, far_y], [x1, y1], [far_x, y1]]])
    quad = cv2.perspectiveTransform(corners, np.linalg.inv(H))[0]
    return ColorNonogramGeometry(warped, rows, cols, origin, row_corners, col_corners, quad.astype(np.float32))
