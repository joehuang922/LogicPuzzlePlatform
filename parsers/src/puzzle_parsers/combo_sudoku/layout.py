"""Combo-sudoku layout: which 9x9 sub-boards a page holds, and where.

Every sub-board sits on one shared cell lattice, aligned to 3x3 rooms, so the
layout is found without assuming any shape:

1. Find grid-line crossings (junctions) on a straightened, Android-sized copy.
2. Give each junction integer (row, col) indices by walking from neighbour to
   neighbour with locally measured steps, so tilt, perspective and a page fold
   only matter between neighbours. A faint line (the fold of a two-page
   spread) is bridged, and its hidden junctions (up to two in a row, or one
   past a board's edge) filled
   in where a line runs between the found ones either side.
3. A room exists when its 4x4 junctions are (nearly) all there: printed gaps
   between boards, and holes enclosed by boards, have no inner lines.
4. Sub-boards are the fewest 3x3-room blocks that cover exactly the rooms
   present. Shapes that more than one set of boards explains are returned as
   alternatives for the parser to settle with the clues.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass

import cv2
import numpy as np
from numpy.typing import NDArray
from scipy.spatial import cKDTree

from puzzle_parsers.grid_utils import _projection_pitch, estimate_cell_pitch

# Geometry runs at Android upload size. A giant board sent at its original
# size can have cells too small to trace there, so when no layout is found the
# search retries on bigger copies, up to native and then upscaled (a phone
# photo of a whole jumbo page leaves cells ~20px, whose faint 1px thin lines
# only trace once enlarged). Readers get native pixels.
WORK_MAX_SIDE = 2000
_WORK_GROWTH = 1.5
_MAX_UPSCALE = 2.0
# The smallest cell (px) the line masks can trace.
_MIN_PITCH = 12
# A room counts as present with at most three junctions missing (a board
# corner whose thin lines break off: the corner and both its neighbours), and
# at most one of its four inner ones; holes and margins have no inner ones.
# The room phase is chosen with at most two missing: a phase a cell off
# gathers rooms of 13 too.
_ROOM_MIN_JUNCTIONS = 13
_PHASE_MIN_JUNCTIONS = 14
_ROOM_MIN_INNER = 3
# Junction search radius around the predicted position, as a fraction of a cell.
_STEP_TOL = 0.3
# The most boards a layout search considers (the biggest printed so far: 59).
_MAX_BOARDS = 80

Room = tuple[int, int]  # (room_row, room_col)


class LayoutError(ValueError):
    """The page shows no combo-sudoku layout the parser can trust."""


@dataclass
class ComboLayout:
    """Where the sub-boards and rooms are.

    ``boards`` are candidate sub-board sets, each a list of ``(x, y)`` room
    origins; more than one means the shape alone is ambiguous. ``rooms`` maps
    every present room (row, col), relative to the top-left room, to its 4x4
    junctions in native image coordinates (NaN where none was found).
    ``cell_px`` is the native cell pitch.
    """

    boards: list[list[tuple[int, int]]]
    rooms: dict[Room, NDArray]
    cell_px: float
    room_rows: int
    room_cols: int
    debug: dict


def find_layout(image: NDArray) -> ComboLayout:
    gray = image if image.ndim == 2 else cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    scale = min(1.0, WORK_MAX_SIDE / max(gray.shape[:2]))
    while True:
        try:
            return _layout_at(gray, scale)
        except LayoutError:
            if scale >= _MAX_UPSCALE:
                raise
            # Land on native on the way up, then grow past it.
            scale = 1.0 if scale < 1.0 < scale * _WORK_GROWTH else min(
                _MAX_UPSCALE, scale * _WORK_GROWTH)


def _layout_at(gray: NDArray, scale: float) -> ComboLayout:
    work = gray if scale == 1.0 else cv2.resize(
        gray, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    angle = _skew_angle(work)
    rot = cv2.getRotationMatrix2D((work.shape[1] / 2, work.shape[0] / 2), angle, 1.0)
    if abs(angle) >= 0.1:
        work = cv2.warpAffine(work, rot, (work.shape[1], work.shape[0]),
                              flags=cv2.INTER_LINEAR, borderValue=255)
    binary = _binary(work)

    # The lattice with the most rooms that split into whole boards: a wrong
    # pitch can trace more rooms, but not ones that make up boards.
    traced = False
    covers: list[list[Room]] = []
    for tier in _pitch_candidates(work, binary):
        lattices = [f for f in (_lattice_at(binary, p) for p in tier)
                    if f and f[2] and not _cells_split(binary, f[0], f[1])]
        traced = traced or bool(lattices)
        for pitch, grid, rooms, phase in sorted(lattices, key=lambda f: -len(f[2])):
            covers = _min_covers(rooms)
            if covers:
                break
        if covers:
            break
    if not traced:
        raise LayoutError("No combo-sudoku grid found on the page.")
    if not covers:
        raise LayoutError(
            "The grid does not split into whole 9x9 sudoku boards; "
            "try a straighter photo of the whole puzzle."
        )

    # Native coordinates: undo the rotation, then the resize.
    inv = cv2.invertAffineTransform(rot)
    r_min = min(r for r, _ in rooms)
    c_min = min(c for _, c in rooms)
    native: dict[Room, NDArray] = {}
    for (R, C) in rooms:
        pts = np.full((4, 4, 2), np.nan, np.float32)
        for i in range(4):
            for j in range(4):
                p = grid.get((phase[0] + 3 * R + i, phase[1] + 3 * C + j))
                if p is not None:
                    x, y = inv @ np.array([p[0], p[1], 1.0])
                    pts[i, j] = (x / scale, y / scale)
        native[(R - r_min, C - c_min)] = pts

    boards = [sorted(((C - c_min, R - r_min) for R, C in cover), key=lambda b: (b[1], b[0]))
              for cover in covers]
    return ComboLayout(
        boards=boards,
        rooms=native,
        cell_px=pitch / scale,
        room_rows=max(r for r, _ in native) + 1,
        room_cols=max(c for _, c in native) + 1,
        debug={"work": work, "grid": grid, "phase": phase, "pitch": pitch},
    )


# --- lines and junctions ----------------------------------------------------

def _binary(gray: NDArray) -> NDArray:
    return cv2.adaptiveThreshold(
        cv2.GaussianBlur(gray, (3, 3), 0), 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 15, 5,
    )


def _skew_angle(gray: NDArray) -> float:
    """Rotation (degrees) that makes the grid lines axis-aligned."""
    s = min(1.0, 1000 / max(gray.shape[:2]))
    small = gray if s == 1.0 else cv2.resize(gray, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    ink = _binary(small)
    h, w = ink.shape
    centre = (w / 2, h / 2)

    def sharpness(a: float) -> float:
        m = cv2.getRotationMatrix2D(centre, a, 1.0)
        r = cv2.warpAffine(ink, m, (w, h), borderValue=0).astype(np.float32)
        return float((r.sum(axis=1) ** 2).sum() + (r.sum(axis=0) ** 2).sum())

    coarse = max(np.arange(-8, 8.01, 0.5), key=sharpness)
    return float(max(np.arange(coarse - 0.5, coarse + 0.51, 0.1), key=sharpness))


def _pitch_candidates(gray: NDArray, binary: NDArray) -> list[list[float]]:
    """Pitches to trace, in tiers: the next tier only when none before it
    yields a lattice that splits into boards."""
    # The shared estimate needs both axes to agree, which a keystoned photo
    # breaks; each axis's own pitch is tried too and the lattice decides.
    # Those look for at most 64 cells across the page, and a giant board that
    # doesn't fill the frame has more: they then read two or three cells as
    # one, so a half and a third of each are the fallback tier.
    ink = (binary > 0).astype(np.float32)
    found = [float(p) for p in (estimate_cell_pitch(gray), _projection_pitch(ink.sum(axis=1)),
                                _projection_pitch(ink.sum(axis=0))) if p]
    fallback = [p / d for d in (2, 3) for p in found if p / d >= _MIN_PITCH]
    seen: list[float] = []
    tiers: list[list[float]] = []
    for tier in (found, fallback):
        kept = []
        for p in tier:
            if all(abs(p - o) > 0.1 * o for o in seen):
                seen.append(p)
                kept.append(p)
        tiers.append(kept)
    return tiers


def _line_masks(binary: NDArray, pitch: float) -> tuple[NDArray, NDArray]:
    # Longer than any digit stroke, shorter than one cell edge.
    k = max(5, int(round(pitch * 0.8)))
    thick = cv2.dilate(binary, np.ones((3, 3), np.uint8))
    h = cv2.morphologyEx(thick, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (k, 1)))
    v = cv2.morphologyEx(thick, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, k)))
    return h, v


def _grow(pitch: float) -> int:
    return max(3, int(round(pitch * 0.12))) | 1


def _junctions(h: NDArray, v: NDArray, pitch: float) -> NDArray:
    # Thin lines stop at a thick border's inner edge: grow both masks so the
    # T-junctions along every outline still overlap.
    g = _grow(pitch)
    ker = np.ones((g, g), np.uint8)
    cross = cv2.bitwise_and(cv2.dilate(h, ker), cv2.dilate(v, ker))
    n, _, stats, cents = cv2.connectedComponentsWithStats(cross, 8)
    lim = pitch * 0.5
    keep = [cents[i] for i in range(1, n) if stats[i, 2] < lim and stats[i, 3] < lim]
    return np.array(keep, np.float32).reshape(-1, 2)


def _lattice_at(binary: NDArray, pitch: float):
    h, v = _line_masks(binary, pitch)
    pts = _junctions(h, v, pitch)
    if len(pts) < 16:
        return None
    grid = _index_lattice(pts, pitch)
    # A junction sits up to a grow margin inside a thick border (see
    # _junctions), so the fill looks for each line that far either side.
    g = _grow(pitch)
    _fill_hidden(grid, cv2.dilate(h, np.ones((2 * g + 1, 1), np.uint8)),
                 cv2.dilate(v, np.ones((1, 2 * g + 1), np.uint8)))
    phase, rooms = _rooms_present(grid)
    return pitch, grid, rooms, phase


def _index_lattice(pts: NDArray, pitch: float) -> dict[tuple[int, int], NDArray]:
    """Integer (row, col) for the largest connected set of junctions."""
    tree = cKDTree(pts)
    tol = pitch * _STEP_TOL
    # Seed inside a board first: a junction with a neighbour one pitch away on
    # all four sides. A walk seeded on a header box (a question badge whose
    # band is about a cell tall) learns a wrong step and, since a walk claims
    # every junction it reaches, would mis-index the boards for good.
    offsets = pitch * np.array([[1, 0], [-1, 0], [0, 1], [0, -1]], np.float32)
    dists, _ = tree.query(pts[:, None, :] + offsets[None])
    order = np.argsort(~(dists <= tol).all(axis=1), kind="stable")
    best: dict[int, tuple[int, int]] = {}
    seen = np.zeros(len(pts), bool)
    for seed in order:
        if seen[seed]:
            continue
        idx = {seed: (0, 0)}
        step = {seed: (np.array([pitch, 0.0]), np.array([0.0, pitch]))}
        queue = deque([seed])
        seen[seed] = True
        while queue:
            a = queue.popleft()
            r, c = idx[a]
            ux, uy = step[a]
            for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                for n in (1, 2):  # 2 bridges one missing column or row (a fold)
                    d, b = tree.query(pts[a] + n * (dc * ux + dr * uy))
                    if d <= tol:
                        break
                if d > tol or seen[b]:
                    continue
                seen[b] = True
                idx[b] = (r + n * dr, c + n * dc)
                delta = (pts[b] - pts[a]) / n
                step[b] = (delta * dc, uy) if dc else (ux, delta * dr)
                queue.append(b)
        if len(idx) > len(best):
            best = idx
    r0 = min(r for r, _ in best.values())
    c0 = min(c for _, c in best.values())
    return {(r - r0, c - c0): pts[k] for k, (r, c) in best.items()}


def _ink_along(mask: NDArray, p: NDArray, q: NDArray, frac: float = 0.8) -> bool:
    n = max(2, int(np.hypot(*(q - p))))
    xs = np.linspace(p[0], q[0], n).round().astype(int).clip(0, mask.shape[1] - 1)
    ys = np.linspace(p[1], q[1], n).round().astype(int).clip(0, mask.shape[0] - 1)
    return bool((mask[ys, xs] > 0).mean() >= frac)


def _fill_hidden(grid: dict, h: NDArray, v: NDArray) -> None:
    """Add junctions a faint line hides: a line runs between two found
    junctions with one or two missing ones on it (gaps between boards, and
    holes, have no line). Repeated until nothing changes, so a junction filled
    along one line can anchor the next: on a dashed, curling page the thin
    lines one way can vanish and leave only the other way's to go by."""
    rows = max(r for r, _ in grid) + 1
    cols = max(c for _, c in grid) + 1
    while True:
        add = {}
        for r in range(rows):
            for c in range(cols):
                if (r, c) not in grid:
                    p = _hidden_at(grid, h, v, r, c)
                    if p is not None:
                        add[(r, c)] = p
        if not add:
            return
        grid.update(add)


def _hidden_at(grid: dict, h: NDArray, v: NDArray, r: int, c: int) -> NDArray | None:
    for span in (2, 3):
        for k in range(1, span):
            for a, b, mask in (((r, c - k), (r, c - k + span), h),
                               ((r - k, c), (r - k + span, c), v)):
                if a in grid and b in grid and _ink_along(mask, grid[a], grid[b]):
                    return grid[a] + (grid[b] - grid[a]) * k / span
    # A board's outer corner or edge, with nothing found beyond it to bridge
    # from: one step past two found junctions, where the line runs on to it
    # and a crossing line passes through it (a margin, hole or gap has none).
    for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        a, b = (r + dr, c + dc), (r + 2 * dr, c + 2 * dc)
        if a not in grid or b not in grid:
            continue
        along, cross = (h, v) if dc else (v, h)
        step = grid[a] - grid[b]
        p = grid[a] + step
        side = np.array([-step[1], step[0]]) * 0.5
        # A thin crossing line may stop short of a thick border.
        if _ink_along(along, grid[a], p) and (
                _ink_along(cross, p, p + side, 0.5) or _ink_along(cross, p, p - side, 0.5)):
            return p
    return None


def _cells_split(binary: NDArray, pitch: float, grid: dict) -> bool:
    """True when grid lines cross the middle of most cells: the lattice
    has a multiple of the real pitch (a "cell" made of several cells)."""
    h, v = _line_masks(binary, pitch / 3)
    crossed = total = 0
    for (r, c), p in grid.items():
        q = grid.get((r + 1, c + 1))
        if q is None:
            continue
        total += 1
        mid = (p + q) / 2
        d = (q - p) * 0.3
        crossed += (_ink_along(h, mid - [0, d[1]], mid + [0, d[1]], 0.01)
                    or _ink_along(v, mid - [d[0], 0], mid + [d[0], 0], 0.01))
    return total > 0 and crossed > 0.8 * total


# --- rooms and boards -------------------------------------------------------

def _room_ok(grid: dict, r0: int, c0: int, min_junctions: int = _ROOM_MIN_JUNCTIONS) -> bool:
    inner = sum((r0 + i, c0 + j) in grid for i in (1, 2) for j in (1, 2))
    total = sum((r0 + i, c0 + j) in grid for i in range(4) for j in range(4))
    return inner >= _ROOM_MIN_INNER and total >= min_junctions


def _rooms_present(grid: dict) -> tuple[tuple[int, int], set[Room]]:
    """Rooms on the room phase that yields the most well-found ones."""
    rows = max(r for r, _ in grid) + 1
    cols = max(c for _, c in grid) + 1

    def rooms_at(pr: int, pc: int, min_junctions: int) -> set[Room]:
        return {
            (R, C)
            for R in range(rows // 3 + 1)
            for C in range(cols // 3 + 1)
            if _room_ok(grid, pr + 3 * R, pc + 3 * C, min_junctions)
        }

    phase = max(((pr, pc) for pr in range(3) for pc in range(3)),
                key=lambda ph: len(rooms_at(*ph, _PHASE_MIN_JUNCTIONS)))
    return phase, rooms_at(*phase, _ROOM_MIN_JUNCTIONS)


def _block(b: Room) -> set[Room]:
    return {(b[0] + i, b[1] + j) for i in range(3) for j in range(3)}


def _drop_strays(rooms: set[Room], held: set[Room]) -> set[Room]:
    """Without the rooms no board can hold that also touch none that one
    can: lines in a page's art or title, apart from the boards. A board
    missing a room keeps its others, which touch its neighbours, so it
    still fails the cover rather than vanishing."""
    stray = rooms - held
    reach = set(held)
    grew = True
    while grew:
        grew = False
        for r, c in list(stray - reach):
            if any((r + dr, c + dc) in reach for dr, dc in ((0, 1), (0, -1), (1, 0), (-1, 0))):
                reach.add((r, c))
                grew = True
    return rooms & reach


def _min_covers(rooms: set[Room]) -> list[list[Room]]:
    """Every smallest set of 3x3-room blocks whose union is exactly ``rooms``."""
    cands = [b for b in rooms if _block(b) <= rooms]
    if not cands:
        return []
    rooms = _drop_strays(rooms, set().union(*map(_block, cands)))
    holders = {rm: [b for b in cands if rm in _block(b)] for rm in rooms}
    if any(not v for v in holders.values()):
        return []
    found: set[tuple[Room, ...]] = set()

    def search(chosen: list[Room], covered: set[Room], limit: int) -> None:
        rest = rooms - covered
        if not rest:
            found.add(tuple(sorted(chosen)))
            return
        if len(chosen) >= limit:
            return
        # Branch on the room the fewest blocks can cover.
        rm = min(rest, key=lambda x: len(holders[x]))
        for b in holders[rm]:
            search(chosen + [b], covered | _block(b), limit)

    # A board holds nine rooms, so no fewer than rooms / 9 can cover them.
    for limit in range(-(-len(rooms) // 9), min(len(cands), _MAX_BOARDS) + 1):
        search([], set(), limit)
        if found:
            return [list(c) for c in sorted(found)]
    return []
