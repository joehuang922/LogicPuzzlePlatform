"""Balloon Box grid detection.

A plain rectangular grid: solid outer border, dashed inner lines, no rooms.
Some cells are printed in a grey halftone. Samples are phone photos that also
show parts of neighbouring boards; ``rectify_board`` picks the one complete
bordered grid and ``find_grid_lines`` fits the lattice (it handles dashed
lines, as shikaku and nikuzuke). The photo is median-blurred first so a sharp
photo's halftone dots don't read as a fine grid.

Grey cells: each cell's level is a low percentile of its inset crop over the
pixels that aren't digit ink, so a grey cell's halftone dots pull it down while
flat paper stays white. Levels are divided by the lighting at that
cell: a quadratic surface fitted to the white cells' levels, so a page curl, a
shadow or a finger's shade doesn't turn white cells grey. The cut sits between
the two clusters of those ratios; fitting and splitting alternate a few rounds.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray

from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.grid_utils import find_grid_lines, rectify_board

# Median blur (px) applied to the photo before the board is found (halftone dots).
HALFTONE_BLUR = 3
# Fraction of a cell trimmed off each side before measuring its brightness.
FILL_MARGIN = 0.2
# A cell's level: this percentile of its inset crop, digit ink left out. A grey
# cell's halftone dots pull it well down; flat paper stays at paper white.
LEVEL_PERCENTILE = 40
# Ink: darker than this fraction of the board's paper, in blobs wider than
# INK_OPEN of a cell (a digit stroke, not a halftone dot), grown by INK_GROW.
INK_CUT = 0.5
INK_OPEN = 0.06
INK_GROW = 0.2
# Ratio clusters closer than this are one class: a board with no grey cells.
MIN_CONTRAST = 0.12
# Rounds of: fit the lighting to the white cells, then re-split grey from white.
LIGHTING_ROUNDS = 4

@dataclass
class BalloonBoxGeometry:
    grid: BoardGrid
    # rows x cols, True for a grey cell
    grey: NDArray


def split_dark(values: NDArray) -> NDArray:
    """True where a value is in the dark cluster.

    Two-means finds the two cluster means; the cut then sits in the widest gap
    between consecutive values inside that range. Grey cells spread wide (lighting,
    halftone density) while white cells bunch at paper, so the plain midpoint of the
    means can fall inside the grey spread.
    """
    flat = np.sort(values.ravel())
    lo, hi = float(flat[0]), float(flat[-1])
    if hi - lo < MIN_CONTRAST:
        return np.zeros(values.shape, dtype=bool)
    cut = (lo + hi) / 2
    dark_mean, light_mean = lo, hi
    for _ in range(30):
        dark, light = flat[flat <= cut], flat[flat > cut]
        if len(dark) == 0 or len(light) == 0:
            break
        dark_mean, light_mean = float(dark.mean()), float(light.mean())
        new = (dark_mean + light_mean) / 2
        if abs(new - cut) < 1e-4:
            cut = new
            break
        cut = new
    inside = flat[(flat >= dark_mean) & (flat <= light_mean)]
    if len(inside) >= 2:
        gaps = np.diff(inside)
        k = int(np.argmax(gaps))
        cut = float(inside[k] + inside[k + 1]) / 2
    return values <= cut


def cell_levels(gray: NDArray, h: list[int], v: list[int]) -> NDArray:
    """Each cell's level (LEVEL_PERCENTILE of its inset crop, ink left out), as a
    fraction of the board's paper brightness."""
    rows, cols = len(h) - 1, len(v) - 1
    pitch = ((h[-1] - h[0]) / rows + (v[-1] - v[0]) / cols) / 2
    paper = max(float(np.percentile(gray, 95)), 1.0)
    ink = (gray < INK_CUT * paper).astype(np.uint8)
    disc = lambda f: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(pitch * f) | 1,) * 2)  # noqa: E731
    ink = cv2.dilate(cv2.morphologyEx(ink, cv2.MORPH_OPEN, disc(INK_OPEN)), disc(INK_GROW)) > 0
    work = gray.astype(np.float32)
    work[ink] = np.nan

    def level(r: int, c: int) -> float:
        crop = crop_cell(work, h[r], h[r + 1], v[c], v[c + 1], margin=FILL_MARGIN)
        light = crop[~np.isnan(crop)]
        return float(np.percentile(light, LEVEL_PERCENTILE)) / paper if light.size else 1.0

    return np.array([[level(r, c) for c in range(cols)] for r in range(rows)])


def _lighting(levels: NDArray, white: NDArray) -> NDArray:
    """The paper brightness at every cell: a quadratic surface fitted to the white cells."""
    rows, cols = levels.shape
    rr, cc = np.mgrid[0:rows, 0:cols]
    y = rr / max(rows - 1, 1) - 0.5
    x = cc / max(cols - 1, 1) - 0.5
    terms = np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], axis=-1)
    if white.sum() < terms.shape[-1] * 2:
        return np.full(levels.shape, float(np.median(levels[white])) if white.any() else float(levels.max()))
    coef, *_ = np.linalg.lstsq(terms[white], levels[white], rcond=None)
    return np.maximum(terms @ coef, 1e-3)


def classify_grey(levels: NDArray) -> tuple[NDArray, NDArray]:
    """(grey mask, level / lighting ratios). Starts from a split of the raw levels, then
    alternates fitting the lighting to the white cells and splitting the ratios."""
    grey = split_dark(levels)
    ratios = levels
    for _ in range(LIGHTING_ROUNDS):
        ratios = levels / _lighting(levels, ~grey)
        new = split_dark(ratios)
        if (new == grey).all():
            break
        grey = new
    return grey, ratios


def detect_balloon_box_grid(image: NDArray, debug_dir: str | None = None) -> BalloonBoxGeometry:
    debug_path = Path(debug_dir) if debug_dir else None
    if debug_path:
        debug_path.mkdir(parents=True, exist_ok=True)

    # A sharp full-size photo resolves the grey halftone into dots, whose ~16 px
    # lattice the shared pitch estimate takes for the cells (board 1 read 46 columns).
    # A 3 px median blur melts the dots into flat grey and leaves lines and digits.
    board = rectify_board(cv2.medianBlur(image, HALFTONE_BLUR))
    warped_gray = cv2.cvtColor(board.warped, cv2.COLOR_BGR2GRAY)
    h_lines, v_lines = find_grid_lines(warped_gray)
    rows, cols = len(h_lines) - 1, len(v_lines) - 1
    if rows < 1 or cols < 1:
        raise ValueError("Balloon Box: no grid found")
    grid = board.to_native(BoardGrid(warped=board.warped, h_lines=h_lines, v_lines=v_lines, quad=board.quad))
    gray = cv2.cvtColor(grid.warped, cv2.COLOR_BGR2GRAY)
    grey, ratios = classify_grey(cell_levels(gray, grid.h_lines, grid.v_lines))

    if debug_path:
        vis = grid.warped.copy()
        for y in grid.h_lines:
            cv2.line(vis, (0, y), (vis.shape[1], y), (0, 180, 0), 2)
        for x in grid.v_lines:
            cv2.line(vis, (x, 0), (x, vis.shape[0]), (180, 0, 0), 2)
        for r in range(rows):
            for c in range(cols):
                cy = (grid.h_lines[r] + grid.h_lines[r + 1]) // 2
                cx = (grid.v_lines[c] + grid.v_lines[c + 1]) // 2
                color = (0, 0, 255) if grey[r, c] else (0, 200, 0)
                cv2.circle(vis, (cx, cy), 8, color, -1)
                cv2.putText(vis, f"{ratios[r, c]:.2f}", (cx - 30, cy + 30), cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
        cv2.imwrite(str(debug_path / "01_cells.png"), vis)

    return BalloonBoxGeometry(grid=grid, grey=grey)
