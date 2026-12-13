from __future__ import annotations

from pydantic import BaseModel


class DiagonalSudokuBoard(BaseModel):
    # 9 x 9; 0 = empty, 1-9 = given digit. The two main diagonals come with the type.
    hints: list[list[int]]
