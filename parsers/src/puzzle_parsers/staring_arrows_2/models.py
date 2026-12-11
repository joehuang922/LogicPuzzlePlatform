from __future__ import annotations

from pydantic import BaseModel


class StaringArrows2Board(BaseModel):
    # rows x cols: -1 = white, 0-4 = black cell with that number, 5 = black cell
    cells: list[list[int]]
