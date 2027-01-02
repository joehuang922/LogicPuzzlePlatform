"""Ensure Pydantic models stay consistent with canonical JSON Schemas."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from puzzle_parsers.sudoku.models import SudokuBoard
from puzzle_parsers.block_kakuro.models import BlockKakuroBoard
from puzzle_parsers.combo_sudoku.models import ComboSudokuBoard
from puzzle_parsers.nurimaze.models import NurimazeBoard
from puzzle_parsers.number_link.models import NumberLinkBoard
from puzzle_parsers.hell_golf.models import HellGolfBoard
from puzzle_parsers.tentaishow.models import TentaishowBoard
from puzzle_parsers.heyawake.models import HeyawakeBoard
from puzzle_parsers.shikaku.models import ShikakuBoard
from puzzle_parsers.ripple_effect.models import RippleEffectBoard
from puzzle_parsers.hitori.models import HitoriBoard
from puzzle_parsers.yajilin.models import YajilinBoard
from puzzle_parsers.picto_link.models import PictoLinkBoard
from puzzle_parsers.kuralin.models import KuralinBoard
from puzzle_parsers.unequal_sudoku.models import UnequalSudokuBoard
from puzzle_parsers.joint_sudoku.models import JointSudokuBoard
from puzzle_parsers.chain_sudoku.models import ChainSudokuBoard
from puzzle_parsers.corner_chain.models import CornerChainBoard
from puzzle_parsers.sinkamino.models import SinkaminoBoard
from puzzle_parsers.balance_link.models import BalanceLinkBoard
from puzzle_parsers.l_ring.models import LRingBoard
from puzzle_parsers.yajilix.models import YajilixBoard
from puzzle_parsers.majority_yajilix.models import MajorityYajilixBoard
from puzzle_parsers.half_full_paint.models import HalfFullPaintBoard
from puzzle_parsers.melon_pie.models import MelonPieBoard
from puzzle_parsers.tetro_chain_k.models import TetroChainKBoard
from puzzle_parsers.three_way_road.models import ThreeWayRoadBoard
from puzzle_parsers.dumbbell.models import DumbbellBoard
from puzzle_parsers.dot_plate.models import DotPlateBoard
from puzzle_parsers.staring_arrows_2.models import StaringArrows2Board
from puzzle_parsers.fake_arrow.models import FakeArrowBoard
from puzzle_parsers.chain_block.models import ChainBlockBoard
from puzzle_parsers.kurodoko.models import KurodokoBoard
from puzzle_parsers.sukoro.models import SukoroBoard
from puzzle_parsers.yajisan_kazusan.models import YajisanKazusanBoard
from puzzle_parsers.middle_loop.models import MiddleLoopBoard
from puzzle_parsers.dotchi_loop.models import DotchiLoopBoard
from puzzle_parsers.icebarn.models import IcebarnBoard
from puzzle_parsers.kinkonkan.models import KinkonkanBoard
from puzzle_parsers.nikuzuke.models import NikuzukeBoard
from puzzle_parsers.balloon_box.models import BalloonBoxBoard
from puzzle_parsers.heyamaru.models import HeyamaruBoard
from puzzle_parsers.ore_dango.models import OreDangoBoard
from puzzle_parsers.zigzag_sudoku.models import ZigzagSudokuBoard
from puzzle_parsers.framed_sudoku.models import FramedSudokuBoard
from puzzle_parsers.calc_sudoku.models import CalcSudokuBoard
from puzzle_parsers.arrow_sudoku.models import ArrowSudokuBoard
from puzzle_parsers.diagonal_sudoku.models import DiagonalSudokuBoard
from puzzle_parsers.diff_one_sudoku.models import DiffOneSudokuBoard
from puzzle_parsers.perfect_l_ring.models import PerfectLRingBoard
from puzzle_parsers.double_l_ring.models import DoubleLRingBoard
from puzzle_parsers.mannequin_gate_2.models import MannequinGate2Board
from puzzle_parsers.hashi.models import HashiBoard
from puzzle_parsers.skeleton_puzzle.models import SkeletonPuzzleBoard
from puzzle_parsers.number_skeleton.models import NumberSkeletonBoard
from puzzle_parsers.zebra_rope.models import ZebraRopeBoard
from puzzle_parsers.picturesque_maze.models import PicturesqueMazeBoard
from puzzle_parsers.color_nonogram.models import ColorNonogramBoard
from puzzle_parsers.irregular_nonogram.models import IrregularNonogramBoard
from puzzle_parsers.whimsical_knight.models import WhimsicalKnightBoard
from puzzle_parsers.omino_tree.models import OminoTreeBoard
from puzzle_parsers.minus_room.models import MinusRoomBoard
from puzzle_parsers.tile_paint.models import TilePaintBoard
from puzzle_parsers.country_road.models import CountryRoadBoard
from puzzle_parsers.validate import validate_canon

SCHEMA_DIR = Path(__file__).parents[2] / "schemas" / "canon"

MODELS = {
    "sudoku": SudokuBoard,
    "combo-sudoku": ComboSudokuBoard,
    "nurimaze": NurimazeBoard,
    "number-link": NumberLinkBoard,
    "hell-golf": HellGolfBoard,
    "tentaishow": TentaishowBoard,
    "heyawake": HeyawakeBoard,
    "shikaku": ShikakuBoard,
    "ripple-effect": RippleEffectBoard,
    "hitori": HitoriBoard,
    "yajilin": YajilinBoard,
    "picto-link": PictoLinkBoard,
    "kuralin": KuralinBoard,
    "unequal-sudoku": UnequalSudokuBoard,
    "joint-sudoku": JointSudokuBoard,
    "chain-sudoku": ChainSudokuBoard,
    "corner-chain": CornerChainBoard,
    "sinkamino": SinkaminoBoard,
    "balance-link": BalanceLinkBoard,
    "l-ring": LRingBoard,
    "yajilix": YajilixBoard,
    "majority-yajilix": MajorityYajilixBoard,
    "half-full-paint": HalfFullPaintBoard,
    "melon-pie": MelonPieBoard,
    "tetro-chain-k": TetroChainKBoard,
    "three-way-road": ThreeWayRoadBoard,
    "dumbbell": DumbbellBoard,
    "dot-plate": DotPlateBoard,
    "staring-arrows-2": StaringArrows2Board,
    "chain-block": ChainBlockBoard,
    "kurodoko": KurodokoBoard,
    "sukoro": SukoroBoard,
    "yajisan-kazusan": YajisanKazusanBoard,
    "middle-loop": MiddleLoopBoard,
    "dotchi-loop": DotchiLoopBoard,
    "icebarn": IcebarnBoard,
    "kinkonkan": KinkonkanBoard,
    "nikuzuke": NikuzukeBoard,
    "balloon-box": BalloonBoxBoard,
    "heyamaru": HeyamaruBoard,
    "ore-dango": OreDangoBoard,
    "zigzag-sudoku": ZigzagSudokuBoard,
    "framed-sudoku": FramedSudokuBoard,
    "calc-sudoku": CalcSudokuBoard,
    "arrow-sudoku": ArrowSudokuBoard,
    "diagonal-sudoku": DiagonalSudokuBoard,
    "diff-1-sudoku": DiffOneSudokuBoard,
    "perfect-l-ring": PerfectLRingBoard,
    "double-l-ring": DoubleLRingBoard,
    "mannequin-gate-2": MannequinGate2Board,
    "hashi": HashiBoard,
    "skeleton-puzzle": SkeletonPuzzleBoard,
    "number-skeleton": NumberSkeletonBoard,
    "zebra-rope": ZebraRopeBoard,
    "picturesque-maze": PicturesqueMazeBoard,
    "color-nonogram": ColorNonogramBoard,
    "irregular-nonogram": IrregularNonogramBoard,
    "whimsical-knight": WhimsicalKnightBoard,
    "omino-tree": OminoTreeBoard,
    "minus-room": MinusRoomBoard,
    "tile-paint": TilePaintBoard,
    "country-road": CountryRoadBoard,
    "fake-arrow": FakeArrowBoard,
    "block-kakuro": BlockKakuroBoard,
}


@pytest.mark.parametrize("slug,model_cls", MODELS.items())
def test_pydantic_models_match_json_schema(slug, model_cls):
    schema_path = SCHEMA_DIR / f"{slug}.json"
    assert schema_path.exists(), f"Missing schema file: {schema_path}"

    canon_schema = json.loads(schema_path.read_text())
    pydantic_schema = model_cls.model_json_schema()

    canon_required = set(canon_schema.get("required", []))
    pydantic_required = set(pydantic_schema.get("required", []))
    assert canon_required == pydantic_required, (
        f"{slug}: required fields diverged — "
        f"canon={canon_required}, pydantic={pydantic_required}"
    )

    canon_props = set(canon_schema.get("properties", {}).keys())
    pydantic_props = set(pydantic_schema.get("properties", {}).keys())
    assert canon_props == pydantic_props, (
        f"{slug}: property keys diverged — "
        f"only in canon: {canon_props - pydantic_props}, "
        f"only in pydantic: {pydantic_props - canon_props}"
    )


def test_valid_sudoku_passes():
    data = {"hints": [[0] * 9 for _ in range(9)]}
    validate_canon("sudoku", data)


def test_valid_big_sudoku_passes():
    data = {"room_width": 6, "room_height": 5, "hints": [[0] * 30 for _ in range(30)]}
    validate_canon("sudoku", data)


def test_invalid_sudoku_fails():
    # The schema bounds the shape (N x N, N = room_width * room_height, is the API's
    # semantic check); a digit above 30 or a 31-wide row is out on its face.
    with pytest.raises(Exception):
        validate_canon("sudoku", {"hints": [[31] * 9 for _ in range(9)]})
    with pytest.raises(Exception):
        validate_canon("sudoku", {"hints": [[0] * 31 for _ in range(9)]})


def test_valid_combo_sudoku_passes():
    data = {
        "room_width": 3,
        "room_height": 3,
        "subboards": [
            {"x": 0, "y": 0, "hints": [[0] * 9 for _ in range(9)]},
        ],
    }
    validate_canon("combo-sudoku", data)


def test_invalid_combo_sudoku_fails():
    data = {"subboards": [{"x": 0, "y": 0, "hints": [[0] * 9]}]}
    with pytest.raises(Exception):
        validate_canon("combo-sudoku", data)


def test_valid_nurimaze_passes():
    data = {
        "cells": [[0, 3], [4, 0]],
        "grids": {
            "h": [[0, 1]],
            "v": [[1], [0]],
        },
    }
    validate_canon("nurimaze", data)


def test_invalid_nurimaze_fails():
    data = {
        "cells": [[0, 5]],  # 5 is out of range
        "grids": {"h": [], "v": [[0]]},
    }
    with pytest.raises(Exception):
        validate_canon("nurimaze", data)


def test_valid_number_link_passes():
    data = {"cells": [[1, 0], [0, 1]]}
    validate_canon("number-link", data)


def test_invalid_number_link_fails():
    data = {"cells": [[1, 0], [0, -1]]}  # negative value out of range
    with pytest.raises(Exception):
        validate_canon("number-link", data)


def test_valid_hell_golf_passes():
    data = {
        "lakes": [[0, 1], [0, 0]],
        "balls": [{"r": 0, "c": 0, "n": 1}],
        "goals": [[1, 1]],
    }
    validate_canon("hell-golf", data)


def test_invalid_hell_golf_fails():
    data = {
        "lakes": [[0, 2], [0, 0]],  # 2 is out of range (only 0/1 allowed)
        "balls": [{"r": 0, "c": 0, "n": 1}],
        "goals": [[1, 1]],
    }
    with pytest.raises(Exception):
        validate_canon("hell-golf", data)


def test_valid_tentaishow_passes():
    data = {
        "width": 10,
        "height": 10,
        "dots": [{"dr": 1, "dc": 5, "color": 0}, {"dr": 4, "dc": 4, "color": 1}],
    }
    validate_canon("tentaishow", data)


def test_invalid_tentaishow_fails():
    data = {
        "width": 10,
        "height": 10,
        "dots": [{"dr": 1, "dc": 5, "color": 2}],  # color out of range (0/1 only)
    }
    with pytest.raises(Exception):
        validate_canon("tentaishow", data)


def test_valid_heyawake_passes():
    data = {
        "width": 4,
        "height": 4,
        "rooms": [
            {"r": 0, "c": 0, "w": 2, "h": 2, "clue": 1},
            {"r": 0, "c": 2, "w": 2, "h": 2, "clue": None},
            {"r": 2, "c": 0, "w": 4, "h": 2},
        ],
    }
    validate_canon("heyawake", data)


def test_invalid_heyawake_fails():
    data = {
        "width": 4,
        "height": 4,
        "rooms": [{"r": 0, "c": 0, "w": 2}],  # missing required "h"
    }
    with pytest.raises(Exception):
        validate_canon("heyawake", data)


def test_valid_shikaku_passes():
    data = {"cells": [[6, 0, 4], [0, 0, 0], [2, 0, 0]]}
    validate_canon("shikaku", data)


def test_invalid_shikaku_fails():
    data = {"cells": [[6, 0, 4], [0, -1, 0]]}  # negative value out of range
    with pytest.raises(Exception):
        validate_canon("shikaku", data)


def test_valid_ripple_effect_passes():
    data = {
        "cells": [[0, 2], [1, 0]],
        "edges": {"h": [[0, 0]], "v": [[1], [1]]},
    }
    validate_canon("ripple-effect", data)


def test_invalid_ripple_effect_fails():
    data = {
        "cells": [[0, 2], [1, 0]],
        "edges": {"h": [[0, 2]], "v": [[1], [1]]},  # 2 out of range (0/1 only)
    }
    with pytest.raises(Exception):
        validate_canon("ripple-effect", data)


def test_valid_hitori_passes():
    data = {"cells": [[1, 2, 1], [3, 3, 2], [2, 1, 3]]}
    validate_canon("hitori", data)


def test_invalid_hitori_fails():
    data = {"cells": [[1, 2, 1], [3, 0, 2], [2, 1, 3]]}  # 0 not allowed: every cell holds a number
    with pytest.raises(Exception):
        validate_canon("hitori", data)


def test_valid_yajilin_passes():
    data = {
        "cells": [
            [{"dir": "down", "num": 1}, None, None],
            [None, None, {"dir": "left", "num": 0}],
        ]
    }
    validate_canon("yajilin", data)


def test_invalid_yajilin_fails():
    data = {"cells": [[{"dir": "diagonal", "num": 1}, None]]}  # dir must be up/down/left/right
    with pytest.raises(Exception):
        validate_canon("yajilin", data)


def test_valid_picto_link_passes():
    data = {"cells": [[2, 0, 0, 0, 1], [2, 0, 0, 0, 0], [0, 4, 0, 0, 4]]}
    validate_canon("picto-link", data)


def test_invalid_picto_link_fails():
    data = {"cells": [[2, 0], [0, -1]]}  # negative value out of range
    with pytest.raises(Exception):
        validate_canon("picto-link", data)
