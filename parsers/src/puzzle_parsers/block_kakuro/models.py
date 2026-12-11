from __future__ import annotations

from pydantic import BaseModel

from puzzle_parsers.kakuro.models import KakuroCell


class KakuroBlock(BaseModel):
    # Top-left cell (row, col), size, and the digit total printed in the
    # bottom-right cell.
    top: int
    left: int
    rows: int
    cols: int
    sum: int


class BlockKakuroBoard(BaseModel):
    cells: list[list[KakuroCell]]
    blocks: list[KakuroBlock]
