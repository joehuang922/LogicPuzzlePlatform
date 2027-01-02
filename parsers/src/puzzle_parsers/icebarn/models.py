from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class IcebarnArrows(BaseModel):
    # rows x (cols-1), right of a cell: 0 = none, 1 = right, 2 = left
    h: list[list[int]]
    # (rows-1) x cols, below a cell: 0 = none, 1 = down, 2 = up
    v: list[list[int]]


class IcebarnOpening(BaseModel):
    side: Literal["top", "right", "bottom", "left"]
    # The column for top and bottom, the row for left and right
    index: int


class IcebarnBoard(BaseModel):
    model_config = ConfigDict(populate_by_name=True, serialize_by_alias=True)

    # rows x cols: 0 = white, 1 = ice
    cells: list[list[int]]
    arrows: IcebarnArrows
    entry: IcebarnOpening = Field(alias="in")
    out: IcebarnOpening
