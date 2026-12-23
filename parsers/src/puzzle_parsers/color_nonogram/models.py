from __future__ import annotations

from pydantic import BaseModel


class ColorRun(BaseModel):
    count: int
    color: int  # 1-based index into ColorNonogramBoard.palette


class ColorNonogramBoard(BaseModel):
    palette: list[str]
    rowClues: list[list[ColorRun]]
    colClues: list[list[ColorRun]]
