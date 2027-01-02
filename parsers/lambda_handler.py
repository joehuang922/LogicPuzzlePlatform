"""AWS Lambda handler for puzzle image parsing (container-based, Function URL)."""
from __future__ import annotations

import json
import os
import sys
import traceback

from puzzle_parsers.errors import ParseError

print("=== Lambda handler module loading ===")
print(f"Python: {sys.version}")
print(f"LAMBDA_TASK_ROOT: {os.environ.get('LAMBDA_TASK_ROOT', '?')}")

HEADERS = {
    "Content-Type": "application/json",
}

_ocr = None
_parsers: dict = {}

# Puzzle types whose parsers need the local EasyOCR backend. Everything else
# either does OCR via the Gemini vision API or has no text to read, so it must
# not pay the ~7s EasyOCR model-load cost. Keep this in sync with the
# ``ocr_backend=`` arguments in ``_PARSER_FACTORIES``.
_OCR_TYPES = frozenset({1, 2, 4, 5, 7, 9, 11, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 30, 34, 38, 39, 41, 45, 51, 52, 53, 54, 55, 57, 58, 60, 62, 63, 64, 65, 66, 67, 70, 71, 72, 73, 74})


def _get_ocr():
    """Lazily build the shared EasyOCR backend on first use by an OCR parser."""
    global _ocr
    if _ocr is None:
        from puzzle_parsers.recognition import EasyOcrBackend

        model_dir = os.environ.get("EASYOCR_MODULE_PATH")
        print(f"  === Initializing EasyOCR (model_dir={model_dir}) ===")
        _ocr = EasyOcrBackend(model_storage_directory=model_dir)
        print("  === EasyOCR initialized ===")
    return _ocr


def _build_parser(puzzle_type: int):
    """Construct a single parser on demand, importing only what it needs.

    EasyOCR is initialized only for puzzle types in ``_OCR_TYPES``; types like
    kakuro that read via the Gemini API (or have no text) skip that cost
    entirely, shaving several seconds off their cold-start latency.
    """
    ocr = _get_ocr() if puzzle_type in _OCR_TYPES else None

    if puzzle_type == 1:
        from puzzle_parsers.sudoku.parser import SudokuParser
        return SudokuParser(ocr_backend=ocr)
    if puzzle_type == 2:
        from puzzle_parsers.combo_sudoku.parser import ComboSudokuParser
        return ComboSudokuParser(ocr_backend=ocr)
    if puzzle_type == 3:
        from puzzle_parsers.nurimaze.parser import NurimazeParser
        return NurimazeParser()
    if puzzle_type == 4:
        from puzzle_parsers.double_choco.parser import DoubleChocoParser
        return DoubleChocoParser(ocr_backend=ocr)
    if puzzle_type == 5:
        from puzzle_parsers.slitherlink.parser import SlitherlinkParser
        return SlitherlinkParser(ocr_backend=ocr)
    if puzzle_type == 6:
        from puzzle_parsers.nonogram.parser import NonogramParser
        return NonogramParser()
    if puzzle_type == 7:
        from puzzle_parsers.masyu.parser import MasyuParser
        return MasyuParser(ocr_backend=ocr)
    if puzzle_type == 8:
        from puzzle_parsers.pencils.parser import PencilsParser
        return PencilsParser()
    if puzzle_type == 9:
        from puzzle_parsers.nuritwin.parser import NuritwinParser
        return NuritwinParser(ocr_backend=ocr)
    if puzzle_type == 10:
        from puzzle_parsers.slalom.parser import SlalomParser
        return SlalomParser()
    if puzzle_type == 11:
        from puzzle_parsers.shakashaka.parser import ShakashakaParser
        return ShakashakaParser(ocr_backend=ocr)
    if puzzle_type == 12:
        from puzzle_parsers.kakuro.parser import KakuroParser
        return KakuroParser()
    if puzzle_type == 13:
        from puzzle_parsers.yajilin.parser import YajilinParser
        return YajilinParser()
    if puzzle_type == 14:
        from puzzle_parsers.fillomino.parser import FillominoParser
        return FillominoParser(ocr_backend=ocr)
    if puzzle_type == 15:
        from puzzle_parsers.lits.parser import LitsParser
        return LitsParser()
    if puzzle_type == 16:
        from puzzle_parsers.choco_banana.parser import ChocoBananaParser
        return ChocoBananaParser(ocr_backend=ocr)
    if puzzle_type == 17:
        from puzzle_parsers.number_link.parser import NumberLinkParser
        return NumberLinkParser(ocr_backend=ocr)
    if puzzle_type == 18:
        from puzzle_parsers.akari.parser import AkariParser
        return AkariParser(ocr_backend=ocr)
    if puzzle_type == 19:
        from puzzle_parsers.hell_golf.parser import HellGolfParser
        return HellGolfParser(ocr_backend=ocr)
    if puzzle_type == 20:
        from puzzle_parsers.tentaishow.parser import TentaishowParser
        return TentaishowParser(ocr_backend=ocr)
    if puzzle_type == 21:
        from puzzle_parsers.heyawake.parser import HeyawakeParser
        return HeyawakeParser(ocr_backend=ocr)
    if puzzle_type == 22:
        from puzzle_parsers.shikaku.parser import ShikakuParser
        return ShikakuParser(ocr_backend=ocr)
    if puzzle_type == 23:
        from puzzle_parsers.norinori.parser import NorinoriParser
        return NorinoriParser(ocr_backend=ocr)
    if puzzle_type == 24:
        from puzzle_parsers.nurikabe.parser import NurikabeParser
        return NurikabeParser(ocr_backend=ocr)
    if puzzle_type == 25:
        from puzzle_parsers.ripple_effect.parser import RippleEffectParser
        return RippleEffectParser(ocr_backend=ocr)
    if puzzle_type == 26:
        from puzzle_parsers.hitori.parser import HitoriParser
        return HitoriParser(ocr_backend=ocr)
    if puzzle_type == 27:
        from puzzle_parsers.picto_link.parser import PictoLinkParser
        return PictoLinkParser(ocr_backend=ocr)
    if puzzle_type == 28:
        from puzzle_parsers.kuralin.parser import KuralinParser
        return KuralinParser()
    if puzzle_type == 29:
        from puzzle_parsers.unequal_sudoku.parser import UnequalSudokuParser
        return UnequalSudokuParser(ocr_backend=ocr)
    if puzzle_type == 64:
        from puzzle_parsers.joint_sudoku.parser import JointSudokuParser
        return JointSudokuParser(ocr_backend=ocr)
    if puzzle_type == 65:
        from puzzle_parsers.framed_sudoku.parser import FramedSudokuParser
        return FramedSudokuParser(ocr_backend=ocr)
    if puzzle_type == 66:
        from puzzle_parsers.calc_sudoku.parser import CalcSudokuParser
        return CalcSudokuParser(ocr_backend=ocr)
    if puzzle_type == 53:
        from puzzle_parsers.chain_sudoku.parser import ChainSudokuParser
        return ChainSudokuParser(ocr_backend=ocr)
    if puzzle_type == 30:
        from puzzle_parsers.corner_chain.parser import CornerChainParser
        return CornerChainParser(ocr_backend=ocr)
    if puzzle_type == 31:
        from puzzle_parsers.sinkamino.parser import SinkaminoParser
        return SinkaminoParser()
    if puzzle_type == 32:
        from puzzle_parsers.balance_link.parser import BalanceLinkParser
        return BalanceLinkParser()
    if puzzle_type == 33:
        from puzzle_parsers.l_ring.parser import LRingParser
        return LRingParser()
    if puzzle_type == 46:
        from puzzle_parsers.yajilix.parser import YajilixParser
        return YajilixParser()
    if puzzle_type == 47:
        from puzzle_parsers.majority_yajilix.parser import MajorityYajilixParser
        return MajorityYajilixParser()
    if puzzle_type == 48:
        from puzzle_parsers.half_full_paint.parser import HalfFullPaintParser
        return HalfFullPaintParser()
    if puzzle_type == 49:
        from puzzle_parsers.melon_pie.parser import MelonPieParser
        return MelonPieParser()
    if puzzle_type == 50:
        from puzzle_parsers.tetro_chain_k.parser import TetroChainKParser
        return TetroChainKParser()
    if puzzle_type == 51:
        from puzzle_parsers.chain_block.parser import ChainBlockParser
        return ChainBlockParser(ocr_backend=ocr)
    if puzzle_type == 73:
        from puzzle_parsers.kurodoko.parser import KurodokoParser
        return KurodokoParser(ocr_backend=ocr)
    if puzzle_type == 74:
        from puzzle_parsers.sukoro.parser import SukoroParser
        return SukoroParser(ocr_backend=ocr)
    if puzzle_type == 75:
        from puzzle_parsers.yajisan_kazusan.parser import YajisanKazusanParser
        return YajisanKazusanParser()
    if puzzle_type == 76:
        from puzzle_parsers.middle_loop.parser import MiddleLoopParser
        return MiddleLoopParser()
    if puzzle_type == 77:
        from puzzle_parsers.dotchi_loop.parser import DotchiLoopParser
        return DotchiLoopParser()
    if puzzle_type == 79:
        from puzzle_parsers.icebarn.parser import IcebarnParser
        return IcebarnParser()
    if puzzle_type == 78:
        from puzzle_parsers.kinkonkan.parser import KinkonkanParser
        return KinkonkanParser()
    if puzzle_type == 52:
        from puzzle_parsers.zigzag_sudoku.parser import ZigzagSudokuParser
        return ZigzagSudokuParser(ocr_backend=ocr)
    if puzzle_type == 63:
        from puzzle_parsers.diagonal_sudoku.parser import DiagonalSudokuParser
        return DiagonalSudokuParser(ocr_backend=ocr)
    if puzzle_type == 67:
        from puzzle_parsers.diff_one_sudoku.parser import DiffOneSudokuParser
        return DiffOneSudokuParser(ocr_backend=ocr)
    if puzzle_type == 54:
        from puzzle_parsers.nikuzuke.parser import NikuzukeParser
        return NikuzukeParser(ocr_backend=ocr)
    if puzzle_type == 70:
        from puzzle_parsers.balloon_box.parser import BalloonBoxParser
        return BalloonBoxParser(ocr_backend=ocr)
    if puzzle_type == 72:
        from puzzle_parsers.arrow_sudoku.parser import ArrowSudokuParser
        return ArrowSudokuParser(ocr_backend=ocr)
    if puzzle_type == 71:
        from puzzle_parsers.color_nonogram.parser import ColorNonogramParser
        return ColorNonogramParser(ocr_backend=ocr)
    if puzzle_type == 55:
        from puzzle_parsers.heyamaru.parser import HeyamaruParser
        return HeyamaruParser(ocr_backend=ocr)
    if puzzle_type == 56:
        from puzzle_parsers.three_way_road.parser import ThreeWayRoadParser
        return ThreeWayRoadParser()
    if puzzle_type == 57:
        from puzzle_parsers.dumbbell.parser import DumbbellParser
        return DumbbellParser(ocr_backend=ocr)
    if puzzle_type == 58:
        from puzzle_parsers.ore_dango.parser import OreDangoParser
        return OreDangoParser(ocr_backend=ocr)
    if puzzle_type == 59:
        from puzzle_parsers.dot_plate.parser import DotPlateParser
        return DotPlateParser()
    if puzzle_type == 60:
        from puzzle_parsers.staring_arrows_2.parser import StaringArrows2Parser
        return StaringArrows2Parser(ocr_backend=ocr)
    if puzzle_type == 61:
        from puzzle_parsers.fake_arrow.parser import FakeArrowParser
        return FakeArrowParser()
    if puzzle_type == 62:
        from puzzle_parsers.block_kakuro.parser import BlockKakuroParser
        return BlockKakuroParser(ocr_backend=ocr)
    if puzzle_type == 42:
        from puzzle_parsers.perfect_l_ring.parser import PerfectLRingParser
        return PerfectLRingParser()
    if puzzle_type == 68:
        from puzzle_parsers.double_l_ring.parser import DoubleLRingParser
        return DoubleLRingParser()
    if puzzle_type == 43:
        from puzzle_parsers.mannequin_gate_2.parser import MannequinGate2Parser
        return MannequinGate2Parser()
    if puzzle_type == 44:
        from puzzle_parsers.picturesque_maze.parser import PicturesqueMazeParser
        return PicturesqueMazeParser()
    if puzzle_type == 45:
        from puzzle_parsers.irregular_nonogram.parser import IrregularNonogramParser
        return IrregularNonogramParser(ocr_backend=ocr)
    if puzzle_type == 34:
        from puzzle_parsers.hashi.parser import HashiParser
        return HashiParser(ocr_backend=ocr)
    if puzzle_type == 35:
        from puzzle_parsers.skeleton_puzzle.parser import SkeletonPuzzleParser
        return SkeletonPuzzleParser()
    if puzzle_type == 69:
        from puzzle_parsers.number_skeleton.parser import NumberSkeletonParser
        return NumberSkeletonParser()
    if puzzle_type == 36:
        from puzzle_parsers.zebra_rope.parser import ZebraRopeParser
        return ZebraRopeParser()
    if puzzle_type == 37:
        from puzzle_parsers.whimsical_knight.parser import WhimsicalKnightParser
        return WhimsicalKnightParser()
    if puzzle_type == 38:
        from puzzle_parsers.omino_tree.parser import OminoTreeParser
        return OminoTreeParser(ocr_backend=ocr)
    if puzzle_type == 39:
        from puzzle_parsers.minus_room.parser import MinusRoomParser
        return MinusRoomParser(ocr_backend=ocr)
    if puzzle_type == 40:
        # Clue cells hold two numbers each: read with Gemini, like Kakuro.
        from puzzle_parsers.tile_paint.parser import TilePaintParser
        return TilePaintParser()
    if puzzle_type == 41:
        from puzzle_parsers.country_road.parser import CountryRoadParser
        return CountryRoadParser(ocr_backend=ocr)
    return None


def _get_parser(puzzle_type: int):
    """Return the parser for ``puzzle_type``, building and caching it on first use."""
    if puzzle_type not in _parsers:
        print(f"  === Building parser for type {puzzle_type} ===")
        parser = _build_parser(puzzle_type)
        if parser is None:
            return None
        _parsers[puzzle_type] = parser
        print(f"  === Parser {puzzle_type} ready ===")
    return _parsers[puzzle_type]


def _nonogram_strip(body: dict) -> dict:
    """One clue strip of a big nonogram (the web strip editor).

    Body: ``image`` (base64), ``orientation`` ("rows" | "cols"), optional
    ``maxClue`` (the clued lines' length) and ``chunk`` / ``chunks``: read only
    that share of the strip's lines, so a long strip is read by parallel
    requests well inside the 2-minute limit. Every share returns the strip's
    geometry; ``lines`` holds only its own lines, by board-order index.
    """
    import base64

    import cv2
    import numpy as np

    from puzzle_parsers.nonogram_strips.geometry import detect_any
    from puzzle_parsers.nonogram_strips.reader import box_to_original, read_strip

    orientation = body.get("orientation")
    image_b64 = body.get("image")
    if orientation not in ("rows", "cols", "auto") or not image_b64:
        return {
            "statusCode": 400,
            "headers": HEADERS,
            "body": json.dumps({"error": "image (base64) and orientation (rows|cols|auto) are required"}),
        }
    chunks = max(1, int(body.get("chunks", 1)))
    chunk = min(max(0, int(body.get("chunk", 0))), chunks - 1)
    max_clue = body.get("maxClue")
    img = cv2.imdecode(np.frombuffer(base64.b64decode(image_b64), np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return {"statusCode": 400, "headers": HEADERS, "body": json.dumps({"error": "Could not decode image"})}
    print(f"  - nonogram strip {orientation} {img.shape} chunk {chunk + 1}/{chunks}")
    try:
        geometry = None
        if orientation == "auto":
            # Every share decides alike: the choice is deterministic.
            geometry = detect_any(img)
            orientation = geometry.orientation
            max_clue = body.get("maxClueRows" if orientation == "rows" else "maxClueCols") or max_clue
            print(f"  - auto orientation: {orientation}")
        r = read_strip(
            img, orientation, _get_ocr(),
            max_clue=int(max_clue) if max_clue else None, share=(chunk, chunks), geometry=geometry,
        )
    except ValueError as e:
        # Geometry not found: usually the wrong orientation or not a clue strip.
        return {"statusCode": 422, "headers": HEADERS, "body": json.dumps({"error": str(e)})}
    lines = [
        {
            "index": j,
            "clues": ln.clues,
            "complete": ln.complete,
            "flags": ln.flags,
            "boxes": [box_to_original(b, orientation, img.shape) for b in ln.boxes],
            # [clue position, other value]: what the other crop read there
            "alternates": [[i, v] for i, vs in sorted(ln.alternates.items()) for v in vs],
        }
        for j, ln in enumerate(r.lines)
        if "not_read" not in ln.flags
    ]
    return {
        "statusCode": 200,
        "headers": HEADERS,
        "body": json.dumps({
            "orientation": orientation,
            "lineCount": len(r.lines),
            "startBorder": r.start_border,
            "endBorder": r.end_border,
            "thick": r.thick,
            "imageWidth": int(img.shape[1]),
            "imageHeight": int(img.shape[0]),
            "lines": lines,
        }),
    }


def _difficulty_scale(body: dict) -> int | None:
    """The request's ``difficultyScale``: the source's difficulty scale size, or None."""
    value = body.get("difficultyScale")
    if isinstance(value, bool) or not isinstance(value, int) or value < 3:
        return None
    return value


def _relay_labels(body: dict) -> dict:
    """The relay labels of one photo, before its type is picked (the web relay page).

    Body: ``image`` (base64). Returns ``rows``, ``cols``, ``labels``
    (``{"label", "r", "c"}``; label ``"?"`` when its letter wasn't read) and
    ``cells`` (each cell's outline in the image's px), or ``grid: null`` with
    the reason when no board or grid is found: its labels then come from the parse.
    """
    import base64

    import cv2
    import numpy as np

    from puzzle_parsers.relay_labels import locate_relay_labels

    image_b64 = body.get("image")
    if not image_b64:
        return {"statusCode": 400, "headers": HEADERS, "body": json.dumps({"error": "image (base64) is required"})}
    img = cv2.imdecode(np.frombuffer(base64.b64decode(image_b64), np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return {"statusCode": 400, "headers": HEADERS, "body": json.dumps({"error": "Could not decode image"})}
    print(f"  - relay labels {img.shape}")
    try:
        found = locate_relay_labels(img, _get_ocr())
    except (ParseError, ValueError) as e:
        print(f"  - no grid: {e}")
        return {"statusCode": 200, "headers": HEADERS, "body": json.dumps({"grid": None, "reason": str(e)})}
    print(f"  - {found['rows']}x{found['cols']}, labels {found['labels']}")
    return {
        "statusCode": 200,
        "headers": HEADERS,
        "body": json.dumps({
            "grid": {"rows": found["rows"], "cols": found["cols"], "cells": found["cells"]},
            "labels": found["labels"],
            "imageWidth": int(img.shape[1]),
            "imageHeight": int(img.shape[0]),
        }),
    }


def _puzzle_header(body: dict) -> dict:
    """Title / author / difficulty from a scan of a puzzle's header alone.

    For boards too big for one scan (the web big-nonogram strip editor), whose
    header is scanned on its own. Body: ``image`` (base64), optional
    ``difficultyScale`` (see :func:`_difficulty_scale`). Returns
    ``{"metadata": {"title", "author", "difficulty"}}``, any of them null.
    """
    import base64

    import cv2
    import numpy as np

    from puzzle_parsers.metadata_extract import default_metadata_extractor

    image_b64 = body.get("image")
    if not image_b64:
        return {"statusCode": 400, "headers": HEADERS, "body": json.dumps({"error": "image (base64) is required"})}
    img = cv2.imdecode(np.frombuffer(base64.b64decode(image_b64), np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return {"statusCode": 400, "headers": HEADERS, "body": json.dumps({"error": "Could not decode image"})}
    extractor = default_metadata_extractor()
    if extractor is None:
        return {"statusCode": 503, "headers": HEADERS, "body": json.dumps({"error": "Header reading is unavailable"})}
    print(f"  - puzzle header {img.shape}")
    found = extractor.extract_header(img, fallback_scale=_difficulty_scale(body))
    print(f"  [metadata] {found}")
    return {
        "statusCode": 200,
        "headers": HEADERS,
        "body": json.dumps({"metadata": {
            "title": found.get("title"),
            "author": found.get("author"),
            "difficulty": found.get("difficulty"),
        }}),
    }


def _diagnose(body: dict) -> dict:
    """Suspect clues of a board the solver gate found unsolvable.

    Body: ``puzzleType`` and ``canon`` (the canon the gate rejected). Returns
    ``{"diagnosis": {"suspects": [...], "conflict": [...]}}``, or
    ``{"diagnosis": null}`` for a type with no encoder; see ``puzzle_parsers.diagnose``.
    """
    from puzzle_parsers.diagnose import diagnose

    puzzle_type = body.get("puzzleType")
    canon = body.get("canon")
    if not isinstance(puzzle_type, int) or not isinstance(canon, dict):
        return {"statusCode": 400, "headers": HEADERS, "body": json.dumps({"error": "puzzleType and canon are required"})}
    result = diagnose(puzzle_type, canon)
    if result is not None:
        print(f"  [diagnose] type={puzzle_type} suspects={len(result['suspects'])} conflict={len(result['conflict'])}")
    return {"statusCode": 200, "headers": HEADERS, "body": json.dumps({"diagnosis": result})}


def handler(event, context):
    print(f"=== Handler invoked: method={event.get('requestContext', {}).get('http', {}).get('method', event.get('httpMethod', '?'))} ===")


    # Health check (GET or empty body)
    if not event.get("body"):
        return {
            "statusCode": 200,
            "headers": HEADERS,
            "body": json.dumps({
                "status": "ok",
                "python": sys.version,
                "task_root": os.environ.get("LAMBDA_TASK_ROOT", "?"),
            }),
        }

    try:
        import base64
        import cv2
        import numpy as np
        from PIL import Image

        body = json.loads(event["body"])
        if body.get("mode") == "nonogramStrip":
            return _nonogram_strip(body)
        if body.get("mode") == "puzzleHeader":
            return _puzzle_header(body)
        if body.get("mode") == "relayLabels":
            return _relay_labels(body)
        if body.get("mode") == "diagnose":
            return _diagnose(body)
        image_b64 = body.get("image")
        puzzle_type = body.get("puzzleType")

        if not image_b64 or not puzzle_type:
            return {
                "statusCode": 400,
                "headers": HEADERS,
                "body": json.dumps({"error": "image (base64) and puzzleType are required"}),
            }

        print(f"  - puzzleType={puzzle_type}, image_len={len(image_b64)}")

        image_bytes = base64.b64decode(image_b64)
        np_arr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)

        if img is None:
            return {
                "statusCode": 400,
                "headers": HEADERS,
                "body": json.dumps({"error": "Could not decode image"}),
            }

        print(f"  - image decoded: {img.shape}")
        pil_image = Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB))

        parser = _get_parser(puzzle_type)
        if not parser:
            return {
                "statusCode": 400,
                "headers": HEADERS,
                "body": json.dumps({"error": f"Unsupported puzzle type: {puzzle_type}"}),
            }

        result = parser.parse(pil_image, difficulty_scale=_difficulty_scale(body))
        print(f"  - parse complete")

        return {
            "statusCode": 200,
            "headers": HEADERS,
            "body": json.dumps({
                "canon": result.grid,
                # Relay label cells ({"label", "r", "c"}), blanked in the canon;
                # sudoku-family parsers only (see docs/relay).
                "relayLabels": result.relay_labels,
                # Best-effort title/author/difficulty (1..5) read from around the
                # board; any may be null. Clients only use it to pre-fill
                # editable fields.
                "metadata": {
                    "title": result.metadata.title,
                    "author": result.metadata.author,
                    "difficulty": result.metadata.difficulty,
                },
            }),
        }

    except ParseError as e:
        # The photo can't be read (no board found, ...): the message says why
        # and what to retake, and is shown to the uploader as-is.
        print(f"=== PARSE ERROR: {e} ===")
        return {"statusCode": 422, "headers": HEADERS, "body": json.dumps({"error": str(e)})}

    except Exception as e:
        # A crash inside the parser: say so plainly, keeping the raw message
        # (and the trace) for debugging.
        print(f"=== ERROR: {e} ===")
        traceback.print_exc()
        return {
            "statusCode": 500,
            "headers": HEADERS,
            "body": json.dumps({
                "error": f"The parser failed on this photo ({type(e).__name__}: {e}). "
                "Try retaking it; if it keeps failing, report the photo.",
                "trace": traceback.format_exc(),
            }),
        }
