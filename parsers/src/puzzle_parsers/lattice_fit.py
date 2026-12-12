"""Shared lattice fitting for boards whose grid isn't a bordered rectangle.

Used by Picturesque Maze (walls on an unprinted lattice) and Irregular Nonogram (a
staircase figure of board and clue cells). Both locate their figure as the largest block
of ink and hand ``rectify_board`` a frame drawn around it (``figure_frame_image``), then
fit lattice lines with ``comb_pitch`` and ``dp_lines``.
"""
from __future__ import annotations

import cv2
import numpy as np
from numpy.typing import NDArray
from scipy.signal import find_peaks

from puzzle_parsers.grid_utils import ink_intensity

# Closing kernel (fraction of the image's long side) that bridges the one-cell
# entrance/exit gaps when locating the maze. Cells measured 0.5-0.9% of the long side.
_LOCATE_CLOSE = 0.012
# Margin (fraction of the long side) between the maze and the frame handed to
# rectify_board. Cells measured 0.5-0.9% of the long side; bows up to ~1 cell.
_FRAME_MARGIN = 0.006
# Degrees the outline's min-area box may sit off the grid lines before the frame
# is squared to the lines instead (``figure_frame_image(square_to_lines=True)``).
_FRAME_ANGLE_GAP = 2.0
# A step between neighbouring lattice lines may differ from the mean by this
# fraction (a curled page compresses cells near the spine).
_STEP_SLACK = 0.2


def line_angle(dark: NDArray, limit: float = 15.0, step: float = 0.25) -> float:
    """Skew (degrees, ``cv2.getRotationMatrix2D`` convention) that lines the grid's
    strokes up with the axes: the rotation whose row and column ink projections are
    sharpest. Read at ~1000 px."""
    s = min(1.0, 1000 / max(dark.shape[:2]))
    d = cv2.resize(dark, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else dark
    h, w = d.shape[:2]
    best, best_angle = -1.0, 0.0
    for a in np.arange(-limit, limit + step / 2, step):
        r = cv2.warpAffine(d, cv2.getRotationMatrix2D((w / 2, h / 2), float(a), 1.0), (w, h))
        score = float(np.var(r.sum(axis=1, dtype=np.float64)) + np.var(r.sum(axis=0, dtype=np.float64)))
        if score > best:
            best, best_angle = score, float(a)
    return best_angle


def _edge_angle_gap(box: NDArray, direction: NDArray) -> float:
    """Degrees between a box's edges and a direction, modulo 90."""
    e = box[1] - box[0]
    d = (np.degrees(np.arctan2(e[1], e[0])) - np.degrees(np.arctan2(direction[1], direction[0]))) % 90.0
    return float(min(d, 90.0 - d))


def figure_frame_image(image: NDArray, square_to_lines: bool = False) -> NDArray:
    """Grayscale image for ``rectify_board``: the maze's ink with a closed outline.

    ``square_to_lines``: square the frame to the grid lines' angle instead of the
    outline's minimum-area box. A non-rectangular figure (an irregular nonogram's
    staircase) has a min-area box tilted across its notches (~8 deg on an upright
    photo), and the warp sheared the whole lattice. The min-area box is kept unless it
    is more than ``_FRAME_ANGLE_GAP`` off the lines: on a near-rectangular figure the
    two agree and a sub-degree change to the warp flipped borderline OCR reads."""
    ink = ink_intensity(image)
    long_side = max(ink.shape[:2])
    dark = dark_mask(ink, 31)
    k = max(3, int(long_side * _LOCATE_CLOSE))
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (k, k))
    closed = cv2.morphologyEx(dark, cv2.MORPH_CLOSE, kernel)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(closed, 8)
    if n < 2:
        return ink
    best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    block = (labels == best).astype(np.uint8) * 255
    # Open away thin attachments: a page rule or a caption touching the border.
    block = cv2.morphologyEx(block, cv2.MORPH_OPEN, kernel)
    contours, _ = cv2.findContours(block, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not contours:
        return ink
    outline = max(contours, key=cv2.contourArea)
    region = np.zeros_like(block)
    cv2.drawContours(region, [outline], -1, 255, -1)
    out = np.where(region > 0, ink, 255).astype(np.uint8)
    # The board's frame: the block's rotated bounding box grown by a margin, so
    # a border bowing past the four-corner chord (a curled page) stays inside
    # the warp. The lattice is anchored on the printed border later.
    margin = 2 * long_side * _FRAME_MARGIN
    (cx, cy), (bw, bh), angle = cv2.minAreaRect(outline)
    box = cv2.boxPoints(((cx, cy), (bw + margin, bh + margin), angle))
    if square_to_lines:
        rot = cv2.getRotationMatrix2D((0.0, 0.0), line_angle(dark), 1.0)
        if _edge_angle_gap(box, np.linalg.inv(rot[:, :2]) @ np.array([1.0, 0.0])) > _FRAME_ANGLE_GAP:
            upright = outline.reshape(-1, 2).astype(np.float64) @ rot[:, :2].T
            (x0, y0), (x1, y1) = upright.min(axis=0) - margin / 2, upright.max(axis=0) + margin / 2
            corners = np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
            box = (corners @ np.linalg.inv(rot[:, :2]).T).astype(np.float32)
    h, w = ink.shape[:2]
    box[:, 0] = np.clip(box[:, 0], 1, w - 2)
    box[:, 1] = np.clip(box[:, 1], 1, h - 2)
    cv2.polylines(out, [np.round(box).astype(np.int32).reshape(-1, 1, 2)], True, 0, max(2, long_side // 800))
    return out


def dark_mask(gray: NDArray, block: int) -> NDArray:
    return cv2.adaptiveThreshold(
        cv2.GaussianBlur(gray, (3, 3), 0), 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, block | 1, 10,
    )


def strokes(dark: NDArray, horizontal: bool, length: int) -> NDArray:
    """Ink runs at least ``length`` px long along one axis (wall strokes)."""
    size = (length, 1) if horizontal else (1, length)
    return cv2.morphologyEx(dark, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, size))


def comb_pitch(proj: NDArray) -> float | None:
    """First strong autocorrelation peak of a projection, sub-pixel."""
    p = proj.astype(np.float64) - proj.mean()
    if not np.any(p):
        return None
    ac = np.correlate(p, p, "full")[len(p) - 1:]
    ac /= ac[0]
    peaks, _ = find_peaks(ac[: max(8, len(ac) // 4)], height=0.3)
    peaks = [int(k) for k in peaks if k >= 4]
    if not peaks:
        return None
    i = peaks[0]
    a, b, c = ac[i - 1], ac[i], ac[i + 1]
    denom = a - 2 * b + c
    return float(i + (0.5 * (a - c) / denom if denom else 0.0))


def dp_lines(prof: NDArray, first: float, last: float, n: int) -> tuple[NDArray, float]:
    """``n + 1`` line positions from ``first`` to ``last`` with every step within
    ``_STEP_SLACK`` of the mean, placed on the most ink (Viterbi over the profile).
    Returns the positions and the mean ink at the interior lines."""
    a, b = int(round(first)), int(round(last))
    span = b - a
    if span < n * 2:
        return np.linspace(first, last, n + 1), 0.0
    step = span / n
    lo, hi = max(1, int(np.floor(step * (1 - _STEP_SLACK)))), int(np.ceil(step * (1 + _STEP_SLACK)))
    seg = prof[a: b + 1]
    neg = -1e18
    score = np.full(span + 1, neg)
    score[0] = 0.0
    back = np.zeros((n, span + 1), dtype=np.int32)
    for i in range(1, n + 1):
        best = np.full(span + 1, neg)
        arg = np.zeros(span + 1, dtype=np.int32)
        for d in range(lo, hi + 1):
            cand = np.full(span + 1, neg)
            cand[d:] = score[: span + 1 - d]
            better = cand > best
            best[better] = cand[better]
            arg[better] = d
        if i < n:
            best = best + seg
        score, back[i - 1] = best, arg
    if score[span] <= neg / 2:
        return np.linspace(first, last, n + 1), 0.0
    pos = [span]
    for i in range(n, 0, -1):
        pos.append(pos[-1] - back[i - 1][pos[-1]])
    pos = np.array(pos[::-1], dtype=np.float64) + a
    return pos, float(score[span] / max(1, n - 1))
