from __future__ import annotations

from pydantic import BaseModel

from puzzle_parsers.country_road.models import CountryRoadGrids


class KinkonkanClues(BaseModel):
    # "" = no clue, otherwise a letter and a number ("A2"). Columns run left to right, rows
    # top to bottom.
    top: list[str]
    right: list[str]
    bottom: list[str]
    left: list[str]


class KinkonkanBoard(BaseModel):
    grids: CountryRoadGrids
    clues: KinkonkanClues
