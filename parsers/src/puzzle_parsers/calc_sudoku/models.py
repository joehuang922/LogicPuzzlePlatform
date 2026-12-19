from __future__ import annotations

from pydantic import BaseModel


class CalcSudokuBoard(BaseModel):
    """N x N calc sudoku (4 <= N <= 9): unequal sudoku's board, signs and boxes, plus
    sums and differences in the gaps.

    Boxes as unequal sudoku (default 3x3; ``boxes`` False drops them). Defaults are
    omitted from the canon, so a 9x9 board writes no shape fields.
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
    # Numbers in the same gaps: 0 none, > 0 sum, < 0 difference (either order).
    # Optional in the canon (none at all); the parser always writes both.
    right_num: list[list[int]] | None = None
    down_num: list[list[int]] | None = None

    @property
    def size(self) -> int:
        return len(self.hints)

    def canon(self) -> dict:
        """The canon JSON: shape fields only where they differ from the 9x9 default."""
        return self.model_dump(exclude_defaults=True)
