from __future__ import annotations

from pydantic import BaseModel


class ThreeWayRoadCircle(BaseModel):
    dr: int
    dc: int
    color: int  # 0 = white, 1 = black, 2 = gray


class ThreeWayRoadBoard(BaseModel):
    width: int
    height: int
    triangles: list[list[int]]  # [row, col] cells holding a ▽
    circles: list[ThreeWayRoadCircle]
