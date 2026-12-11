from __future__ import annotations

from pydantic import BaseModel


class FakeArrowGrids(BaseModel):
    # (rows-1) x cols: 1 = wall below cell (r, c)
    h: list[list[int]]
    # rows x (cols-1): 1 = wall right of cell (r, c)
    v: list[list[int]]


class FakeArrowBoard(BaseModel):
    # rows x cols: 0 = no arrow, 1 = up, 2 = right, 3 = down, 4 = left
    cells: list[list[int]]
    grids: FakeArrowGrids
