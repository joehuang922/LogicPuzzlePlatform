"""Build the Nikoli difficulty-face reference strip the metadata prompt shows the model.

Crops each of the four faces (with its "?") from a sample scan, scales them to
one height and lays them out left to right over the labels 1-4, the
``difficulty_face`` values. Writes ``puzzle_parsers/assets/difficulty_faces.png``.

Usage::

    python -m tools.build_face_strip
"""
from __future__ import annotations

from pathlib import Path

import cv2
import numpy as np

_REPO_ROOT = Path(__file__).resolve().parents[2]
OUT = _REPO_ROOT / "parsers/src/puzzle_parsers/assets/difficulty_faces.png"

# (scan, face centre x, y, radius) in scan pixels; the "?" hangs below the face.
FACES = [
    ("docs/shakashaka/board-shakashaka.jpg", 586, 1023, 139),         # 1 smiling, #1
    ("docs/shakashaka/board-shakashaka.jpg", 586, 3718, 139),         # 2 serious, #3
    ("docs/shakashaka/board-shakashaka-titled.jpg", 719, 883, 143),   # 3 worried, #4
    ("docs/number-link/board-number-link-giant.png", 593, 38, 22),    # 4 agonized, #27
]

FACE_HEIGHT = 160
GAP = 60
LABEL_HEIGHT = 70


def crop_face(image: np.ndarray, cx: int, cy: int, r: int) -> np.ndarray:
    """The face and its "?": the ink components near the given centre, tightly boxed."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    x0, y0 = max(0, cx - 2 * r), max(0, cy - 2 * r)
    win = gray[y0:cy + 2 * r, x0:cx + 2 * r]
    _, ink = cv2.threshold(win, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)
    n, _, stats, centroids = cv2.connectedComponentsWithStats(ink)
    lx, ly = cx - x0, cy - y0
    # The ring: the biggest component whose box holds the given centre.
    ring = max(
        (i for i in range(1, n)
         if stats[i][0] <= lx <= stats[i][0] + stats[i][2]
         and stats[i][1] <= ly <= stats[i][1] + stats[i][3]),
        key=lambda i: stats[i][4],
    )
    rx, ry, rw, rh, _ = stats[ring]
    boxes = []
    for i in range(1, n):
        x, y, w, h, area = stats[i]
        mx, my = centroids[i]
        # Inside the ring's box, or the "?" dot below it.
        if area >= 4 and rx <= mx <= rx + rw and ry <= my <= ry + 1.5 * rh:
            boxes.append((x, y, x + w, y + h))
    bx0 = min(b[0] for b in boxes)
    by0 = min(b[1] for b in boxes)
    bx1 = max(b[2] for b in boxes)
    by1 = max(b[3] for b in boxes)
    pad = max(2, r // 10)
    face = win[max(0, by0 - pad):by1 + pad, max(0, bx0 - pad):bx1 + pad]
    # Clean paper: stretch to full black-on-white so scans and screenshots match.
    face = cv2.normalize(face, None, 0, 255, cv2.NORM_MINMAX)
    return face


def build() -> np.ndarray:
    faces = []
    for path, cx, cy, r in FACES:
        image = cv2.imread(str(_REPO_ROOT / path))
        face = crop_face(image, cx, cy, r)
        scale = FACE_HEIGHT / face.shape[0]
        faces.append(cv2.resize(face, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC))

    width = sum(f.shape[1] for f in faces) + GAP * (len(faces) + 1)
    strip = np.full((FACE_HEIGHT + LABEL_HEIGHT + 2 * GAP // 2, width), 255, np.uint8)
    x = GAP
    for label, face in enumerate(faces, start=1):
        strip[GAP // 2:GAP // 2 + FACE_HEIGHT, x:x + face.shape[1]] = face
        text = str(label)
        (tw, _), _ = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, 1.6, 4)
        cv2.putText(
            strip, text, (x + (face.shape[1] - tw) // 2, GAP // 2 + FACE_HEIGHT + LABEL_HEIGHT - 10),
            cv2.FONT_HERSHEY_SIMPLEX, 1.6, 0, 4, cv2.LINE_AA,
        )
        x += face.shape[1] + GAP
    return strip


def main() -> None:
    OUT.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(OUT), build())
    print(f"wrote {OUT.relative_to(_REPO_ROOT)}")


if __name__ == "__main__":
    main()
