"""Arrow sudoku's arrows: circles, the lines leaving them, and their heads.

A circle is a thin ring ~0.42 of a cell in radius. From it a thin grey line runs through
cell centres, stepping to any of the 8 neighbours, to a filled head whose tip lies past
the last cell's centre. Each arrow is followed from its circle one cell at a time, by
testing the straight segment between two centres for ink all along it. Grid lines cross
every segment at its middle (a diagonal one at a grid corner), so the middle is skipped.
"""
from __future__ import annotations

import cv2
import numpy as np
from numpy.typing import NDArray

from puzzle_parsers.board_grid import BoardGrid
from puzzle_parsers.cell_ocr import crop_cell
from puzzle_parsers.ring_probe import (
    INK_CONTRAST,
    RING_SUPPORT,
    paper_level,
    probe_ring,
)

Cell = tuple[int, int]

# The printed ring's radius, in cells.
_RING_RADII = (0.36, 0.38, 0.40, 0.42, 0.44)
# How far beside the centre-to-centre segment the line may run, in cells.
_DRIFT = 0.06
# Share of a segment's samples that must be ink.
_LINE_SUPPORT = 0.9
# The segment part around its middle that holds the crossed grid lines: straight steps
# meet one line head-on, diagonal ones run beside two of them for longer.
_SKIP_STRAIGHT = (0.42, 0.58)
_SKIP_DIAGONAL = (0.37, 0.63)
# A head spreads at least this far, in cells, to each side of the line somewhere around the
# last centre (the line itself is ~0.03 wide). Both sides: a bend has ink on one.
_HEAD_SPREAD = 0.05
# Along an arrow's line, ink no wider than this, in cells, is the line (~0.03, more on a
# blurred photo); a digit there keeps its wider strokes. Every sample reads right from 0.08
# to 0.12, digits on a line included.
_THIN = 0.10
# Half-widths, in cells, of the bands erased along the ring and along the line.
_RING_BAND = 0.05
_LINE_BAND = 0.06
# A digit stands at least this tall, in cells; shorter ink left over is specks of an arrow.
_DIGIT_HEIGHT = 0.35


def find_arrows(geom: BoardGrid) -> list[list[Cell]]:
    """Every arrow, circle first. One without a head, or whose line branches, is dropped."""
    gray = geom.warped_gray
    pitch = (geom.cell_h + geom.cell_w) / 2
    centres = {
        (r, c): geom.point(2 * r + 1, 2 * c + 1) for r in range(geom.rows) for c in range(geom.cols)
    }
    dark = {cell: paper_level(gray, x, y, pitch) - INK_CONTRAST for cell, (x, y) in centres.items()}
    circles = {
        cell
        for cell, (x, y) in centres.items()
        if probe_ring(gray, x, y, pitch, _RING_RADII).support >= RING_SUPPORT
    }

    def linked(a: Cell, b: Cell) -> bool:
        (ax, ay), (bx, by) = centres[a], centres[b]
        length = float(np.hypot(bx - ax, by - ay))
        lo, hi = _SKIP_DIAGONAL if a[0] != b[0] and a[1] != b[1] else _SKIP_STRAIGHT
        ring = 0.48 * pitch / length  # inside a circle there is no line
        start = ring if a in circles else 0.1
        ts = np.concatenate([np.arange(start, lo, 0.02), np.arange(hi, 0.92, 0.02)])
        off = np.linspace(-_DRIFT, _DRIFT, 9) * pitch
        nx, ny = -(by - ay) / length, (bx - ax) / length
        xs = ax + ts[:, None] * (bx - ax) + off[None, :] * nx
        ys = ay + ts[:, None] * (by - ay) + off[None, :] * ny
        ink = _sample(gray, xs, ys) < min(dark[a], dark[b])
        return float(ink.any(axis=1).mean()) >= _LINE_SUPPORT

    def headed(a: Cell, b: Cell) -> bool:
        """Does the line from a to b end in a head at b?"""
        (ax, ay), (bx, by) = centres[a], centres[b]
        length = float(np.hypot(bx - ax, by - ay))
        dx, dy = (bx - ax) / length, (by - ay) / length
        off = np.linspace(-0.2, 0.2, 41)
        for along in np.arange(0.0, 0.3, 0.02):
            xs = bx + (dx * along - dy * off) * pitch
            ys = by + (dy * along + dx * off) * pitch
            ink = _sample(gray, xs, ys) < dark[b]
            near = np.abs(off) <= _HEAD_SPREAD
            if ink[near].all():
                return True
        return False

    arrows: list[list[Cell]] = []
    for circle in sorted(circles):
        path = [circle]
        while True:
            r, c = path[-1]
            steps = [
                (r + dr, c + dc)
                for dr in (-1, 0, 1)
                for dc in (-1, 0, 1)
                if (r + dr, c + dc) in centres
                and (r + dr, c + dc) not in path
                and (r + dr, c + dc) not in circles
                and linked((r, c), (r + dr, c + dc))
            ]
            if len(steps) != 1:
                break
            path.append(steps[0])
        if not steps and len(path) > 1 and headed(path[-2], path[-1]):
            arrows.append(path)
    return arrows


def erase_arrows(geom: BoardGrid, arrows: list[list[Cell]]) -> NDArray:
    """The board without the arrows' ink, so only digits are left to read in their cells.

    Each ring goes whole; the line goes where it is thinner than a digit's stroke; each head
    is painted over, with whatever part of a digit it covers. In the arrows' cells only ink
    as tall as a digit then stays.
    """
    gray = geom.warped_gray
    pitch = (geom.cell_h + geom.cell_w) / 2
    paper = int(np.percentile(gray, 85))
    out = gray.copy()
    k = max(3, round(_THIN * pitch) | 1)
    # Closing a dark-on-light image drops the thin dark strokes and keeps the wide ones.
    wide = cv2.morphologyEx(gray, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    line = np.zeros(gray.shape, np.uint8)
    for arrow in arrows:
        pts = [geom.point(2 * r + 1, 2 * c + 1) for r, c in arrow]
        path = np.int32(np.round(pts))
        cv2.polylines(line, [path], False, 1, max(1, round(2 * _LINE_BAND * pitch)))
        ring = probe_ring(gray, *pts[0], pitch, _RING_RADII)
        centre = (round(ring.cx), round(ring.cy))
        cv2.circle(out, centre, round(ring.r), paper, max(1, round(2 * _RING_BAND * pitch)))
        (ax, ay), (bx, by) = pts[-2], pts[-1]
        length = float(np.hypot(bx - ax, by - ay))
        dx, dy = (bx - ax) / length, (by - ay) / length
        corners = [(-0.18, -0.24), (0.5, -0.1), (0.5, 0.1), (-0.18, 0.24)]
        poly = [[bx + (dx * u - dy * v) * pitch, by + (dy * u + dx * v) * pitch] for u, v in corners]
        cv2.fillPoly(out, [np.int32(np.round(poly))], paper)
    out[(line > 0) & (wide >= paper - INK_CONTRAST)] = paper

    # Each arrow cell on its own, clear of the lines around it.
    for arrow in arrows:
        for r, c in arrow:
            cell = crop_cell(out, geom.h_lines[r], geom.h_lines[r + 1], geom.v_lines[c], geom.v_lines[c + 1])
            ink = (cell < paper - INK_CONTRAST).astype(np.uint8)
            count, _labels, stats, _ = cv2.connectedComponentsWithStats(ink)
            if not any(stats[i, cv2.CC_STAT_HEIGHT] >= _DIGIT_HEIGHT * geom.cell_h for i in range(1, count)):
                cell[:] = paper  # a view on `out`
    return out


def _sample(gray: NDArray, xs: NDArray, ys: NDArray) -> NDArray:
    h, w = gray.shape
    xi = np.clip(np.round(xs).astype(int), 0, w - 1)
    yi = np.clip(np.round(ys).astype(int), 0, h - 1)
    return gray[yi, xi]
