from __future__ import annotations

from pydantic import BaseModel


class ChainBlockBoard(BaseModel):
    # rows x cols; 0 = empty, n > 0 = clue n, -1 = '?' clue (black clue cells)
    cells: list[list[int]]
