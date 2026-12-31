from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class YajisanKazusanClue(BaseModel):
    dir: Literal["up", "down", "left", "right"]
    num: int = Field(ge=0)


class YajisanKazusanBoard(BaseModel):
    # rows x cols; None = no clue
    cells: list[list[Optional[YajisanKazusanClue]]]
