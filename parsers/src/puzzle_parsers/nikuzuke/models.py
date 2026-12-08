from __future__ import annotations

from pydantic import BaseModel


class NikuzukeBoard(BaseModel):
    # rows x cols; 0 = no clue, n > 0 = clue n
    cells: list[list[int]]
    # skeleton paths of [row, col] cells, consecutive cells 8-neighbours
    skeletons: list[list[list[int]]]
