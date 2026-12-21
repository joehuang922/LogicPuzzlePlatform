from __future__ import annotations

from pydantic import BaseModel


class NumberSkeletonBoard(BaseModel):
    # rows x cols; 1 = a white cell, 0 = a black block
    cells: list[list[int]]
    # the number list in print order, as digit strings (leading zeros kept)
    numbers: list[str]

    def canon(self) -> dict:
        return {"cells": self.cells, "numbers": self.numbers}
