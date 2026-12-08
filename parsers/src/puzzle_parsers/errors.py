"""Errors a parser raises for a photo it can't read.

Their message is shown to the person who uploaded the photo (the parser Lambda
returns it as a 422), so it says what is wrong with the photo and what to try,
not what failed in the code.
"""
from __future__ import annotations


class ParseError(ValueError):
    """The photo can't be read; ``str(e)`` is the user-facing reason."""


class BoardNotFoundError(ParseError):
    """No board border was found in the photo."""

    def __init__(self, detail: str = "") -> None:
        msg = (
            "Couldn't find the board's outer border in this photo. Retake it with "
            "the whole board in frame, the border fully visible (no glare or shadow "
            "over it) and the page held straight."
        )
        super().__init__(f"{msg} ({detail})" if detail else msg)
