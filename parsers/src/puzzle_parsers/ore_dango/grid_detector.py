"""Ore Dango geometry: circles on an implicit lattice and the lines between them.

Like Hashi the print has no grid lines or border, only circles, so the circles
come first and the lattice is fitted to them (``hashi.grid_detector`` supplies
the lattice fit and the ring probe). What differs:

1. **Circles.** Lines touch the rings, so a ring's outer contour is not round:
   two linked circles are one blob of ink. The *inside* of a ring is: each
   ring interior is its own paper component, round and filling its enclosing
   circle (a digit inside is a hole of that component, outside its contour).
2. **Board.** Puzzles on one page sit closer than in Hashi: the next puzzle can
   start 1.5 pitches below the last row. Two circles chain into one board only
   when they are within ~2.3 pitches *and* their offset is a whole number of
   pitches both ways; the neighbour puzzle is off the lattice by half a pitch.
3. **Recovery.** Every empty lattice point inside the board is probed for a
   ring inked all round (a digit touching the ring breaks its interior's
   contour). A line through an empty point inks two sectors, a crossing four.
4. **Lines.** From each circle, the first circle in each of the four forward
   directions (right, down, down-right, down-left) is linked when the segment
   between their rims is ink all along. Rims of neighbours that aren't linked
   have paper between them; a line skipping a point crosses only empty paper.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import cv2
import numpy as np
from numpy.typing import NDArray

from puzzle_parsers.hashi.grid_detector import _fit_lattice, _point_position, _probe_ring
from puzzle_parsers.ring_probe import INK_CONTRAST, paper_level

# Long side the circle search shrinks larger images to.
WORK_SIZE = 1600
# Ring interior shape tests.
MIN_CIRCULARITY = 0.8
MIN_DISC_FILL = 0.8
MIN_AREA = 150
# Circles of one board share a radius within this ratio.
RADIUS_RATIO = 1.25
# Board chaining: neighbours within this many pitches, offset within this
# share of a pitch of a lattice step both ways.
CHAIN_PITCHES = 2.3
LATTICE_SLACK = 0.25
# Outer radius of a ring over its interior's: the lattice fit and the ring
# probe expect the ring's own radius.
RING_OVER_INTERIOR = 1.12
# Lines: sampled from this many interior radii out from each centre, ink
# found within this many interior radii either side of the centre line.
RIM_CLEAR = 1.3
LINE_SLACK = 0.12
# Share of the samples that must be ink for a line.
LINE_INK = 0.85
DIRECTIONS = ((0, 1), (1, 0), (1, 1), (1, -1))


@dataclass
class Circle:
    row: int
    col: int
    x: float  # centre, full-image pixels
    y: float


@dataclass
class OreDangoGeometry:
    rows: int
    cols: int
    circles: list[Circle]
    radius: float  # interior radius, pixels
    links: list[list[int]]  # [r1, c1, r2, c2], first end first in reading order
    quad: NDArray = field(repr=False)  # 4x2 corners (TL, TR, BR, BL) around the board


def detect_ore_dango(img_bgr: NDArray, debug_dir: str | None = None) -> OreDangoGeometry:
    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY) if img_bgr.ndim == 3 else img_bgr
    interiors = _find_interiors(gray)
    if len(interiors) == 0:
        raise ValueError("No circles found")
    board = interiors[_board_group(interiors)]
    inner = float(np.median(board[:, 2]))
    rings = board.copy()
    rings[:, 2] *= RING_OVER_INTERIOR
    islands = _fit_lattice(rings)
    islands = _recover_missed(gray, islands, RING_OVER_INTERIOR * inner)
    circles = sorted((Circle(i.row, i.col, i.x, i.y) for i in islands), key=lambda c: (c.row, c.col))
    rows = max(c.row for c in circles) + 1
    cols = max(c.col for c in circles) + 1
    links = _find_links(gray, circles, inner)
    geom = OreDangoGeometry(rows, cols, circles, inner, links, _quad(circles, inner))
    if debug_dir:
        _write_debug(img_bgr, geom, Path(debug_dir))
    return geom


def _find_interiors(gray: NDArray) -> NDArray:
    """(x, y, r) of every round paper region enclosed by ink, full-image pixels."""
    scale = min(1.0, WORK_SIZE / max(gray.shape))
    small = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    ink = cv2.adaptiveThreshold(small, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 51, 15)
    ink = cv2.morphologyEx(ink, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    paper = cv2.bitwise_not(ink)
    # Paper touching the image border is the page, never a ring interior.
    contours, hierarchy = cv2.findContours(paper, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    found = []
    for i, contour in enumerate(contours):
        if hierarchy[0][i][3] != -1:
            continue
        area = cv2.contourArea(contour)
        perimeter = cv2.arcLength(contour, True)
        if area < MIN_AREA or perimeter == 0:
            continue
        (x, y), r = cv2.minEnclosingCircle(contour)
        if 4 * np.pi * area / perimeter**2 > MIN_CIRCULARITY and area / (np.pi * r * r) > MIN_DISC_FILL:
            found.append((x / scale, y / scale, r / scale))
    return np.array(found, dtype=float).reshape(-1, 3)


def _board_group(rings: NDArray) -> list[int]:
    """Indexes of the largest chain of same-sized circles on one lattice."""
    n = len(rings)
    parent = list(range(n))

    def root(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    dist = np.hypot(*(rings[:, None, :2] - rings[None, :, :2]).transpose(2, 0, 1))
    similar = np.maximum(rings[:, None, 2], rings[None, :, 2]) / np.minimum(rings[:, None, 2], rings[None, :, 2])
    similar = similar <= RADIUS_RATIO
    np.fill_diagonal(dist, np.inf)
    for i in range(n):
        near = np.where(similar[i])[0]
        near = near[near != i]
        if len(near) == 0:
            continue
        pitch = float(dist[i, near].min())
        for j in near:
            if j <= i or dist[i, j] > CHAIN_PITCHES * pitch:
                continue
            # Each circle's nearest neighbour is a lattice step away; take the
            # smaller of the two as the pitch.
            p = min(pitch, float(dist[j, np.where(similar[j])[0]].min()))
            u, v = (rings[j, :2] - rings[i, :2]) / p
            if abs(u - round(u)) < LATTICE_SLACK and abs(v - round(v)) < LATTICE_SLACK:
                parent[root(i)] = root(j)
    groups: dict[int, list[int]] = {}
    for i in range(n):
        groups.setdefault(root(i), []).append(i)
    return max(groups.values(), key=len)


def _recover_missed(gray: NDArray, islands: list, ring_radius: float) -> list:
    rows = max(i.row for i in islands) + 1
    cols = max(i.col for i in islands) + 1
    taken = {(i.row, i.col) for i in islands}
    found = list(islands)
    for r in range(rows):
        for c in range(cols):
            if (r, c) in taken:
                continue
            x, y = _point_position(islands, r, c)
            ring = _probe_ring(gray, x, y, ring_radius)
            if ring is not None:
                found.append(type(islands[0])(r, c, ring[0], ring[1], ring_radius))
    return found


def _find_links(gray: NDArray, circles: list[Circle], inner: float) -> list[list[int]]:
    at = {(c.row, c.col): c for c in circles}
    rows = max(c.row for c in circles) + 1
    cols = max(c.col for c in circles) + 1
    links = []
    for a in circles:
        for dr, dc in DIRECTIONS:
            r, c = a.row + dr, a.col + dc
            while 0 <= r < rows and 0 <= c < cols and (r, c) not in at:
                r, c = r + dr, c + dc
            b = at.get((r, c))
            if b is not None and _is_line(gray, a, b, inner):
                links.append([a.row, a.col, b.row, b.col])
    return sorted(links)


def _is_line(gray: NDArray, a: Circle, b: Circle, inner: float) -> bool:
    h, w = gray.shape
    d = np.array([b.x - a.x, b.y - a.y])
    length = float(np.hypot(*d))
    u = d / length
    perp = np.array([-u[1], u[0]])
    start, end = RIM_CLEAR * inner, length - RIM_CLEAR * inner
    if end <= start:
        return False
    ts = np.arange(start, end, max(1.0, inner / 20))
    offsets = np.arange(-LINE_SLACK * inner, LINE_SLACK * inner + 0.5, 1.0)
    pts = (np.array([a.x, a.y])[None, None, :] + ts[:, None, None] * u + offsets[None, :, None] * perp)
    xs = np.clip(np.round(pts[..., 0]).astype(int), 0, w - 1)
    ys = np.clip(np.round(pts[..., 1]).astype(int), 0, h - 1)
    mx, my = (a.x + b.x) / 2, (a.y + b.y) / 2
    threshold = paper_level(gray, mx, my, 3 * inner) - INK_CONTRAST
    dark = (gray[ys, xs] < threshold).any(axis=1)
    return bool(dark.mean() >= LINE_INK)


def _quad(circles: list[Circle], inner: float) -> NDArray:
    xs = [c.x for c in circles]
    ys = [c.y for c in circles]
    pad = 1.6 * inner
    x1, x2 = min(xs) - pad, max(xs) + pad
    y1, y2 = min(ys) - pad, max(ys) + pad
    return np.array([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], dtype=np.float32)


def _write_debug(img_bgr: NDArray, geom: OreDangoGeometry, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    vis = img_bgr.copy() if img_bgr.ndim == 3 else cv2.cvtColor(img_bgr, cv2.COLOR_GRAY2BGR)
    thick = max(2, int(geom.radius / 12))
    at = {(c.row, c.col): c for c in geom.circles}
    for r1, c1, r2, c2 in geom.links:
        a, b = at[(r1, c1)], at[(r2, c2)]
        cv2.line(vis, (int(a.x), int(a.y)), (int(b.x), int(b.y)), (0, 200, 0), thick)
    for c in geom.circles:
        cv2.circle(vis, (int(c.x), int(c.y)), int(geom.radius), (0, 0, 255), thick)
        cv2.putText(
            vis, f"{c.row},{c.col}", (int(c.x - geom.radius), int(c.y - geom.radius)),
            cv2.FONT_HERSHEY_SIMPLEX, geom.radius / 50, (255, 0, 0), thick,
        )
    cv2.polylines(vis, [geom.quad.astype(np.int32)], True, (0, 160, 0), thick)
    cv2.imwrite(str(out / "ore_dango.png"), vis)
