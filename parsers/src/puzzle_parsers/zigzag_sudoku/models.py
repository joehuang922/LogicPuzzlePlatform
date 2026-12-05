from __future__ import annotations

from pydantic import BaseModel


class ZigzagSudokuEdges(BaseModel):
    # 8 x 9: h[r][c] = 1 is a wall between (r, c) and (r + 1, c)
    h: list[list[int]]
    # 9 x 8: v[r][c] = 1 is a wall between (r, c) and (r, c + 1)
    v: list[list[int]]


class ZigzagSudokuBoard(BaseModel):
    # 9 x 9; 0 = empty, 1-9 = given digit
    hints: list[list[int]]
    edges: ZigzagSudokuEdges
