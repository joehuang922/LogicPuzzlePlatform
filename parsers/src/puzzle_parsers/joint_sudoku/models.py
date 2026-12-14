from __future__ import annotations

from pydantic import BaseModel


class JointSudokuBoard(BaseModel):
    """N x N joint sudoku (4 <= N <= 9): rows and columns only, no boxes."""

    # N x N, 0 = empty, 1-N = given
    hints: list[list[int]]
    # N x (N-1): 1 = joint between (r, c) and (r, c+1), 0 = none
    right: list[list[int]]
    # (N-1) x N: 1 = joint between (r, c) and (r+1, c), 0 = none
    down: list[list[int]]

    @property
    def size(self) -> int:
        return len(self.hints)

    def canon(self) -> dict:
        return self.model_dump()
