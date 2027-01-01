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
5. **Bends.** A line may turn on an empty lattice point. Around each one the
   eight directions are probed for ink; a line passing straight over inks two
   opposite arms, so exactly two arms left without an opposite are a bend. Its
   two halves are then found like any line, ending at the point itself.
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
# Bends: each arm of an empty point is sampled over this share of the step to
# the next point (clear of the other arms and of the next circle's rim), ink
# found within this many interior radii either side: the point's position is
# interpolated, not measured.
ARM_SPAN = (0.25, 0.5)
ARM_SLACK = 0.25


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
    links: list[list[int]]  # [r1, c1, r2, c2], first end first in reading order; an end may be a bend
    quad: NDArray = field(repr=False)  # 4x2 corners (TL, TR, BR, BL) around the board
    bends: list[Bend] = field(default_factory=list)  # empty points where a line turns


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
    bends = _find_bends(gray, islands, inner)
    links = _find_links(gray, circles, bends, inner)
    geom = OreDangoGeometry(rows, cols, circles, inner, links, _quad(circles, inner), bends)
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


@dataclass
class Bend(Circle):
    arms: tuple[tuple[int, int], ...]  # the two (drow, dcol) directions its line leaves in


def _find_bends(gray: NDArray, islands: list, inner: float) -> list[Bend]:
    """The empty lattice points where a line turns."""
    rows = max(i.row for i in islands) + 1
    cols = max(i.col for i in islands) + 1
    taken = {(i.row, i.col) for i in islands}
    bends = []
    for r in range(rows):
        for c in range(cols):
            if (r, c) in taken:
                continue
            x, y = _point_position(islands, r, c)
            arms = set()
            for dr, dc in [*DIRECTIONS, *((-dr, -dc) for dr, dc in DIRECTIONS)]:
                if not (0 <= r + dr < rows and 0 <= c + dc < cols):
                    continue
                step = np.array(_point_position(islands, r + dr, c + dc)) - (x, y)
                p, q = (np.array([x, y]) + t * step for t in ARM_SPAN)
                if _inked(gray, p, q, inner, ARM_SLACK):
                    arms.add((dr, dc))
            turning = tuple(sorted(a for a in arms if (-a[0], -a[1]) not in arms))
            if len(turning) == 2:
                bends.append(Bend(r, c, x, y, turning))
    return bends


def _find_links(gray: NDArray, circles: list[Circle], bends: list[Bend], inner: float) -> list[list[int]]:
    at: dict[tuple[int, int], Circle] = {(n.row, n.col): n for n in [*circles, *bends]}
    rows = max(c.row for c in circles) + 1
    cols = max(c.col for c in circles) + 1

    def ends(r: int, c: int, dr: int, dc: int) -> bool:
        """Whether a line arriving at (r, c) in direction (dr, dc) ends there."""
        node = at.get((r, c))
        return node is not None and (not isinstance(node, Bend) or (-dr, -dc) in node.arms)

    links = []
    for a in at.values():
        for dr, dc in DIRECTIONS:
            if isinstance(a, Bend) and (dr, dc) not in a.arms:
                continue
            r, c = a.row + dr, a.col + dc
            while 0 <= r < rows and 0 <= c < cols and not ends(r, c, dr, dc):
                r, c = r + dr, c + dc
            if 0 <= r < rows and 0 <= c < cols and _is_line(gray, a, at[(r, c)], inner):
                links.append([a.row, a.col, r, c])
    # A bend that lost a half was a stray mark: drop what is left of it.
    while loose := [
        b for b in bends if sum([b.row, b.col] in (link[:2], link[2:]) for link in links) == 1
    ]:
        points = [[b.row, b.col] for b in loose]
        links = [link for link in links if link[:2] not in points and link[2:] not in points]
    return sorted(links)


def _is_line(gray: NDArray, a: Circle, b: Circle, inner: float) -> bool:
    p, q = np.array([a.x, a.y]), np.array([b.x, b.y])
    u = (q - p) / float(np.hypot(*(q - p)))
    # Clear the rims of circles; a bend has none, and its position is approximate.
    if not isinstance(a, Bend):
        p = p + RIM_CLEAR * inner * u
    if not isinstance(b, Bend):
        q = q - RIM_CLEAR * inner * u
    slack = ARM_SLACK if isinstance(a, Bend) or isinstance(b, Bend) else LINE_SLACK
    return float(np.dot(q - p, u)) > 0 and _inked(gray, p, q, inner, slack)


def _inked(gray: NDArray, p: NDArray, q: NDArray, inner: float, slack: float) -> bool:
    """Whether the segment from p to q is ink nearly all along, within ``slack`` radii of it."""
    h, w = gray.shape
    length = float(np.hypot(*(q - p)))
    u = (q - p) / length
    perp = np.array([-u[1], u[0]])
    ts = np.arange(0, length, max(1.0, inner / 20))
    offsets = np.arange(-slack * inner, slack * inner + 0.5, 1.0)
    pts = p[None, None, :] + ts[:, None, None] * u + offsets[None, :, None] * perp
    xs = np.clip(np.round(pts[..., 0]).astype(int), 0, w - 1)
    ys = np.clip(np.round(pts[..., 1]).astype(int), 0, h - 1)
    mx, my = (p + q) / 2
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
    at = {(n.row, n.col): n for n in [*geom.circles, *geom.bends]}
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
