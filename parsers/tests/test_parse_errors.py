"""A photo the parser can't read comes back as a plain-language 422, not a crash."""
from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

import cv2
import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parents[1]))

import lambda_handler
from puzzle_parsers.errors import BoardNotFoundError
from puzzle_parsers.grid_utils import rectify_board


def _single_line_photo() -> np.ndarray:
    """A page with one thick vertical line and no board around it.

    The border search settles on the line itself (a kuralin photo whose left
    border was lost to glare picked its right border, 12 x 1576 px).
    """
    img = np.full((1600, 1200, 3), 255, np.uint8)
    img[100:1500, 1000:1012] = 0
    return img


def test_rectify_board_refuses_a_line():
    with pytest.raises(BoardNotFoundError, match="outer border"):
        rectify_board(_single_line_photo())


def test_lambda_returns_readable_422():
    ok, buf = cv2.imencode(".png", _single_line_photo())
    assert ok
    event = {"body": json.dumps({"image": base64.b64encode(buf.tobytes()).decode(), "puzzleType": 28})}
    result = lambda_handler.handler(event, None)
    assert result["statusCode"] == 422
    error = json.loads(result["body"])["error"]
    assert "Couldn't find the board's outer border" in error
    assert "distance" not in error
