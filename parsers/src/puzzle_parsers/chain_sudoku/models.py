from __future__ import annotations

from pydantic import BaseModel


class ChainLinks(BaseModel):
    """Link styles per slot: 0 none, 1 black, 2 grey, 3 white."""

    # N x (N-1): link between (r, c) and (r, c+1)
    h: list[list[int]]
    # (N-1) x N: link between (r, c) and (r+1, c)
    v: list[list[int]]
    # (N-1) x (N-1): link between (r, c) and (r+1, c+1)
    dr: list[list[int]]
    # (N-1) x (N-1): link between (r, c+1) and (r+1, c)
    dl: list[list[int]]


class ChainSudokuBoard(BaseModel):
    """N x N chain sudoku (4 <= N <= 9): a boxless sudoku whose chains of linked cells
    take the place of boxes."""

    # N x N, 0 = empty, 1-N = given
    hints: list[list[int]]
    links: ChainLinks

    @property
    def size(self) -> int:
        return len(self.hints)

    def canon(self) -> dict:
        return self.model_dump()
