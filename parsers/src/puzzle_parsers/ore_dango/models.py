from __future__ import annotations

from pydantic import BaseModel


class OreDangoBoard(BaseModel):
    # rows x cols lattice points: 1 = a circle, 0 = empty
    circles: list[list[int]]
    # a number per point: -1 = none, n >= 0 = the black count of its skewer
    clues: list[list[int]]
    # [r1, c1, r2, c2] per straight line, first end first in reading order, sorted;
    # where two meet on an empty point, the line bends
    links: list[list[int]]
