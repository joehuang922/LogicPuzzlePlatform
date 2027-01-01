from __future__ import annotations

from pydantic import BaseModel, Field


class MiddleLoopDot(BaseModel):
    """A dot in doubled coordinates: cell (r, c) has its centre at (2r + 1, 2c + 1)."""

    dr: int = Field(ge=1)
    dc: int = Field(ge=1)


class MiddleLoopBoard(BaseModel):
    width: int = Field(ge=1)
    height: int = Field(ge=1)
    dots: list[MiddleLoopDot]
