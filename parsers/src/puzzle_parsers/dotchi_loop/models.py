from __future__ import annotations

from pydantic import BaseModel

from puzzle_parsers.country_road.models import CountryRoadGrids


class DotchiLoopBoard(BaseModel):
    # rows x cols: 0 = no circle, 1 = white, 2 = black
    cells: list[list[int]]
    grids: CountryRoadGrids
