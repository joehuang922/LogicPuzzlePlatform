from __future__ import annotations

from pydantic import BaseModel


class KurodokoBoard(BaseModel):
    # rows x cols; 0 = empty, n > 0 = clue n (a circled number)
    cells: list[list[int]]
