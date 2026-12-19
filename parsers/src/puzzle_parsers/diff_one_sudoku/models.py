from __future__ import annotations

from pydantic import BaseModel


class DiffOneSudokuBoard(BaseModel):
    # 9 x 9; 0 = empty, 1-9 = given digit.
    hints: list[list[int]]
    # 9 x 8: 1 = double line between (row, col) and (row, col + 1).
    right: list[list[int]]
    # 8 x 9: 1 = double line between (row, col) and (row + 1, col).
    down: list[list[int]]
