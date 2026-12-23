"""Naming the ink colors of the clue cells.

A clue cell's ground is measured against the page's white, so the light of the photo
drops out. A photo also washes inks out (glare: the sample's solid black reads as 47%
of white, its red as pink), so the grounds are stretched until the darkest channel of
any ink is black. Each ground then takes the named color it is nearest to, except that
a handful of cells close to a common ink of the page are that ink, smudged. To support
a new shade, adjust ``INKS``.
"""
from __future__ import annotations

import cv2
import numpy as np
from numpy.typing import NDArray

# The palette names of the canon (schemas/canon/color-nonogram.json), in palette order,
# with each ink's look as RGB in print. The sample checks black, red, orange and blue;
# the others are usual print inks not yet checked against a page.
INKS: dict[str, tuple[int, int, int]] = {
    "black": (15, 15, 15),
    "red": (215, 45, 50),
    "orange": (245, 125, 45),
    "yellow": (250, 225, 50),
    "green": (45, 150, 80),
    "blue": (25, 85, 200),
    "purple": (125, 55, 150),
    "pink": (245, 140, 180),
    "brown": (130, 75, 40),
    "gray": (145, 145, 145),
}
# An ink naming less than this share of the clues is a smudge of a commoner one when it
# is closer than ``_SMUDGE`` (CIELAB) to that one's typical look on this page.
_RARE = 0.03
_SMUDGE = 32.0
# The most of the page's white a photo's black can be lifted to.
_MAX_BLACK = 0.55


def _lab(rgb: NDArray) -> NDArray:
    """RGB in 0..1 to CIELAB, as an (n, 3) array."""
    return cv2.cvtColor(np.float32(rgb).reshape(1, -1, 3), cv2.COLOR_RGB2Lab)[0]


def name_inks(grounds: NDArray) -> list[str]:
    """The ink name of each ground color, (n, 3) RGB as a share of the page's white."""
    black = min(float(np.percentile(grounds.min(axis=1), 5)), _MAX_BLACK)
    lab = _lab(np.clip((grounds - black) / (1 - black), 0, 1))
    names = np.array(list(INKS))
    inks = _lab(np.array(list(INKS.values())) / 255.0)
    found = names[np.argmin(np.linalg.norm(lab[:, None] - inks[None], axis=2), axis=1)]

    common = [n for n in names if np.sum(found == n) >= max(3, _RARE * len(found))]
    if common:
        looks = np.array([np.median(lab[found == n], axis=0) for n in common])
        for i in np.flatnonzero(~np.isin(found, common)):
            away = np.linalg.norm(looks - lab[i], axis=1)
            if away.min() < _SMUDGE:
                found[i] = common[int(np.argmin(away))]
    return [str(n) for n in found]
