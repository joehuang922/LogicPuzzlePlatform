from __future__ import annotations

from pydantic import BaseModel


class BalloonBoxBoard(BaseModel):
    # rows x cols; -1 = grey cell, 0 = white cell, n >= 1 = white cell with the number n
    cells: list[list[int]]
