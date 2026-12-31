from __future__ import annotations

from pydantic import BaseModel


class SukoroBoard(BaseModel):
    # rows x cols; 0 = no given, 1-4 = a given
    cells: list[list[int]]
