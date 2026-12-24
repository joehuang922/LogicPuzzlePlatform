from __future__ import annotations

from pydantic import BaseModel


class ArrowSudokuBoard(BaseModel):
    # 9 x 9; 0 = empty, 1-9 = given digit.
    hints: list[list[int]]
    # Arrows, each an ordered list of [row, col] cells from the circle to the arrowhead.
    arrows: list[list[list[int]]]
