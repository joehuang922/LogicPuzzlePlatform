from __future__ import annotations

from pydantic import BaseModel


class DotPlateGrids(BaseModel):
    # (rows-1) x cols: 1 = a given line below cell (r, c)
    h: list[list[int]]
    # rows x (cols-1): 1 = a given line right of cell (r, c)
    v: list[list[int]]


class DotPlateBoard(BaseModel):
    # (rows+1) x (cols+1) grid points: 1 = a black dot on the point at cell (r, c)'s top-left
    dots: list[list[int]]
    grids: DotPlateGrids
