from __future__ import annotations

from pydantic import BaseModel


class HeyamaruRoom(BaseModel):
    r: int
    c: int
    w: int
    h: int
    # The room's circle total (○ 1, ◎ 2), or None for a room without a number.
    clue: int | None = None


class HeyamaruBoard(BaseModel):
    width: int
    height: int
    rooms: list[HeyamaruRoom]
