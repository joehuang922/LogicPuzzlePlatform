from __future__ import annotations

from pydantic import BaseModel


class UnequalSudokuBoard(BaseModel):
    """N x N unequal sudoku (4 <= N <= 9).

    Boxes are room_width x room_height (default 3x3, the standard 9x9); ``boxes``
    False drops them (rows and columns only, as the 6x6 minis). Defaults are
    omitted from the canon, so a 9x9 board serializes exactly as before.
    """

    room_width: int = 3
    room_height: int = 3
    boxes: bool = True
    # N x N, 0 = empty, 1-N = given
    hints: list[list[int]]
    # N x (N-1): sign between (r, c) and (r, c+1); 0 none, 1 left smaller (<), 2 left larger (>)
    right: list[list[int]]
    # (N-1) x N: sign between (r, c) and (r+1, c); 0 none, 1 upper smaller (∧), 2 upper larger (∨)
    down: list[list[int]]

    @property
    def size(self) -> int:
        return len(self.hints)

    def canon(self) -> dict:
        """The canon JSON: shape fields only where they differ from the 9x9 default."""
        return self.model_dump(exclude_defaults=True)
